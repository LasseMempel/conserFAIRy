"""Profile use cases (WP-016, ADR-0019): create, update, derive, pin. Authorization by the caller through ProjectPermissions."""

from django.db import transaction
from django.db.models import F
from pydantic import ValidationError

from core.models import Profile, Project, Release
from core.permissions import ProjectPermissions
from core.schemas.profiles import WIDGETS_BY_KIND, ProfileContent, one_form
from core.schemas.words import free_word, word_for
from core.services.errors import Conflict, ErrorItem, Invalid, NotFound
from core.services.projects import ProjectService
from core.services.property_candidates import PropertyCandidates
from core.services.record_fit import FitReport
from core.services.record_revalidation import RecordRevalidation
from core.services.releases import ReleaseService
from core.services.sources.service import VocabularySourceService
from core.services.upgrades import UpgradeCheck, UpgradeReport


class ProfileService:
    def __init__(self, user=None):
        self.user = user

    @staticmethod
    def validate(class_forms: list, default_class: str | None) -> dict:
        try:
            return ProfileContent.model_validate({"class_forms": class_forms, "default_class": default_class}).dump()
        except ValidationError as exc:
            raise Invalid(
                "Invalid profile.", ErrorItem.from_validation(exc, "profile")[:200], code="profile.invalid"
            ) from None

    @staticmethod
    def get(project: Project) -> Profile:
        profile = (
            Profile.objects.filter(project=project)
            .select_related("ontology_release__project", "derived_from__project")
            .first()
        )
        if project.kind != Project.Kind.PROFILE:
            raise NotFound("Only profile projects have a profile.", code="profile.not_profile")
        if profile is None:  # created before WP-112 or an interrupted start: the designer offers `start`
            raise NotFound("This form has not been started yet.", code="profile.missing")
        return profile

    @staticmethod
    def describe(profile: Profile) -> dict:
        def ref(release: Release | None):
            return {"project": release.project.slug, "version": release.version} if release else None

        return {
            "revision": profile.project.revision,
            "widgets": WIDGETS_BY_KIND,
            "ontology": ref(profile.ontology_release),
            "class_forms": profile.class_forms,
            "default_class": profile.default_class,
            "derived_from": ref(profile.derived_from),
        }

    def property_candidates(
        self, project: Project, class_uri: str, inherited: bool = False, reverse: bool = False
    ) -> list[dict]:
        """Properties of the profile's data model release and the releases it builds on that fit `class_uri` (WP-094, WP-137); the
        snapshot is read only when the caller can read the data model (a data model that became private: 404, no hint that it
        exists), built-on releases the caller cannot read are skipped."""
        release = self.get(project).ontology_release
        if not ProjectPermissions(self.user, release.project).can_view():
            raise NotFound("Release not found.", code="release.not_found")
        return PropertyCandidates(release, self.user).for_class(class_uri, inherited, reverse)

    @transaction.atomic
    def start(self, project: Project, ontology_slug: str, version: str, class_uri: str) -> Profile:
        """An empty form of a profile project without one (WP-112): one class form of `class_uri`, a class of a data model release the
        user can read (private data models of others: 404, no hint that they exist). Once per project (409 `profile.exists`)."""
        if project.kind != Project.Kind.PROFILE:
            raise Invalid("Only profile projects have a profile.", code="profile.not_profile")
        locked = Project.objects.select_for_update().get(
            pk=project.pk
        )  # two starts at once: the second one sees the first
        if Profile.objects.filter(project=locked).exists():
            raise Conflict("This form has already been started.", code="profile.exists")
        ontology, _ = ProjectService(self.user).get(ontology_slug)
        release = ReleaseService.get(ontology, version)
        self._require_ontology(release)
        if not PropertyCandidates(release).is_class(class_uri):
            raise Invalid(
                "Choose what the form documents from this version of the data model.",
                field="default_class",
                code="profile.default_class_unknown",
            )
        content = one_form(class_uri, [])
        profile = self.create(locked, release, content["class_forms"], content["default_class"])
        Project.objects.filter(pk=locked.pk).update(revision=F("revision") + 1)
        locked.refresh_from_db(fields=["revision"])
        profile.project = locked
        return profile

    @staticmethod
    def _require_ontology(release: Release) -> None:
        if release.project.kind != Project.Kind.ONTOLOGY:
            raise Invalid("A profile references a release of an ontology project.", code="profile.ontology_kind")

    @staticmethod
    def _default_words(release: Release, class_forms: list) -> list:
        """Class forms without a `word` get one from the class label (D6, Q117), suffixed `-2`, `-3` … while it is taken."""
        rows = ReleaseService.resources_by_uri(release)
        taken = {f.get("word") for f in class_forms if isinstance(f, dict)}
        forms = []
        for form in class_forms:
            if isinstance(form, dict) and "word" not in form:
                label = ((rows.get(form.get("class")) or {}).get("data") or {}).get("label") or {}
                word = word_for(label.get("en") or next(iter(label.values()), ""), str(form.get("class")))
                form = {**form, "word": free_word(word, taken)}
                taken.add(form["word"])
            forms.append(form)
        return forms

    @transaction.atomic
    def create(
        self,
        project: Project,
        ontology_release: Release,
        class_forms: list,
        default_class: str | None,
        derived_from: Release | None = None,
    ) -> Profile:
        if project.kind != Project.Kind.PROFILE:
            raise Invalid("Only profile projects have a profile.", code="profile.not_profile")
        self._require_ontology(ontology_release)
        content = self.validate(self._default_words(ontology_release, class_forms), default_class)
        return Profile.objects.create(
            project=project, ontology_release=ontology_release, derived_from=derived_from, **content
        )

    @transaction.atomic
    def update(
        self, project: Project, class_forms: list, default_class: str | None, revision: int | None = None
    ) -> Profile:
        """Full replacement of the working copy; releases keep their snapshot. Frozen profiles are read-only (ADR-0020).

        `revision`: the project revision the edit is based on (WP-022 optimistic lock); a newer one → 409 with `current`."""
        project = Project.objects.select_for_update().get(pk=project.pk)
        profile = self.get(project)
        if project.origin == Project.Origin.FROZEN:
            raise Conflict("Frozen projects are read-only; derive a copy to adapt the profile.", code="profile.frozen")
        if revision is not None and revision != project.revision:
            raise Conflict(
                "This profile was changed by someone else.",
                extra={"current": self.describe(profile)},
                code="profile.stale",
            )
        content = self.validate(class_forms, default_class)
        sources = VocabularySourceService(self.user)
        for form in content["class_forms"]:
            sources.fix_ambiguous(form["fields"] + form["vocabulary_defaults"])
        profile.class_forms, profile.default_class = content["class_forms"], content["default_class"]
        profile.save(update_fields=["class_forms", "default_class", "updated_at"])
        Project.objects.filter(pk=project.pk).update(revision=F("revision") + 1)
        project.refresh_from_db(fields=["revision"])
        profile.project = project
        return profile

    @transaction.atomic
    def use_ontology_release(
        self, project: Project, version: str, revision: int, dry_run: bool = False
    ) -> tuple[Profile, UpgradeReport]:
        """Move the working copy to a newer release of its ontology (WP-099, ADR-0025 B5) after the compatibility check: missing
        elements refuse (409 with the report), deprecated ones only warn. Releases made before keep naming the old ontology release."""
        project = Project.objects.select_for_update().get(pk=project.pk)  # ADR-0024: same lock as a profile save
        profile = self.get(project)
        if project.origin == Project.Origin.FROZEN:
            raise Conflict("Frozen projects are read-only; derive a copy to adapt the profile.", code="profile.frozen")
        if revision != project.revision:
            raise Conflict(
                "This profile was changed by someone else.",
                extra={"current": self.describe(profile)},
                code="profile.stale",
            )
        current = profile.ontology_release
        if not ProjectPermissions(self.user, current.project).can_view():
            raise NotFound(
                "Release not found.", code="release.not_found"
            )  # the data model became private: no hint that it exists
        target = ReleaseService.get(current.project, version)
        if (target.created_at, target.pk) <= (current.created_at, current.pk):
            raise Invalid(
                "Choose a newer version of the data model.", field="version", code="profile.ontology_not_newer"
            )
        report = UpgradeCheck(current, target).check(UpgradeCheck.profile_uses(profile.class_forms))
        if dry_run:
            return profile, report
        if not report.fits:
            missing = [
                ErrorItem(
                    next(iter(e["label"].values()), e["uri"]),
                    "profile.missing_element",
                    {"label": e["label"] or e["uri"]},
                )
                for e in report.missing[:100]
            ]
            raise Conflict(
                "The newer version of the data model lacks parts this form uses.",
                missing,
                extra={"report": report.as_dict()},
                code="profile.ontology_lacks_parts",
            )
        profile.ontology_release = target
        profile.save(update_fields=["ontology_release", "updated_at"])
        Project.objects.filter(pk=project.pk).update(revision=F("revision") + 1)
        project.refresh_from_db(fields=["revision"])
        profile.project = project
        return profile, report

    @transaction.atomic
    def derive(self, source: Project, version: str, slug: str, title: dict | None = None) -> Project:
        """A new, private, editable profile project from a release of `source` (visible to the user); the user becomes owner."""
        self.get(source)
        release = ReleaseService.get(source, version)
        content = release.snapshot.get("profile")
        if content is None:
            raise Conflict("This release has no profile.", code="release.no_profile")
        ontology = content["ontology"]
        ontology_release = Release.objects.filter(
            project__slug=ontology["project"], version=ontology["version"]
        ).first()
        if ontology_release is None:
            raise Conflict(
                "The ontology release of this profile no longer exists.", code="profile.ontology_release_gone"
            )
        project = ProjectService(self.user).create(
            {
                "slug": slug,
                "kind": Project.Kind.PROFILE,
                "origin": Project.Origin.NEW,
                "title": title or source.title,
                "description": source.description,
                "languages": source.languages,
                "license": source.license,
                "provenance": [
                    {
                        "source_uri": f"{source.slug}@{version}",
                        "title": next(iter(source.title.values()), source.slug),
                        "license": source.license,
                        "attribution": "",
                        "retrieved_at": release.created_at.isoformat(),
                    }
                ],
            }
        )
        self.create(project, ontology_release, content["class_forms"], content["default_class"], derived_from=release)
        return project

    @transaction.atomic
    def pin(
        self, documentation: Project, profile_slug: str, version: str, dry_run: bool = False
    ) -> tuple[Release, FitReport]:
        """Pin a profile release the user can see (public profiles: any logged-in user; private ones: members only).
        Existing records must fit its structure (409 listing them, nothing changes); their issues are recomputed (WP-024 D3).
        `dry_run` only returns the report of which records fit (WP-100)."""
        if documentation.kind != Project.Kind.DOCUMENTATION:
            raise Invalid("Only documentation projects pin a profile.", code="profile.pin_documentation_only")
        profile_project, _ = ProjectService(self.user).get(profile_slug)  # 404 for private profiles of others
        self.get(profile_project)
        release = ReleaseService.get(profile_project, version)
        locked = Project.objects.select_for_update().get(
            pk=documentation.pk
        )  # waits for running record writes (ADR-0024 A4)
        report = RecordRevalidation(locked, self.user).run(release, dry_run)
        if dry_run:
            return release, report
        locked.pinned_profile_release = release
        locked.revision = F("revision") + 1
        locked.save(update_fields=["pinned_profile_release", "revision", "updated_at"])
        documentation.refresh_from_db()
        return release, report
