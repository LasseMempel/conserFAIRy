"""Releases (WP-013, ADR-0004, ADR-0020): immutable, deterministic project snapshots.

Authorization is done by the caller through ProjectPermissions (see core/api/releases.py).
"""

from django.db import IntegrityError, transaction
from django.db.models import F, Func, QuerySet, Subquery
from django.db.models.fields.json import KeyTextTransform

from core.models import Profile, Project, Release, Resource
from core.permissions import ProjectPermissions
from core.schemas.releases import VERSION_PATTERN
from core.services.errors import Conflict, Invalid, NotFound
from core.services.identifiers import UriBuilder, is_absolute_uri

# Project fields that describe the released state (metadata of the scheme/ontology, identity, rights).
PROJECT_FIELDS = (
    "slug",
    "kind",
    "origin",
    "namespace",
    "uri",
    "title",
    "description",
    "languages",
    "license",
    "provenance",
    "metadata",
)


class ReleaseService:
    def __init__(self, user=None):
        self.user = user if getattr(user, "is_authenticated", False) else None

    @staticmethod
    def by_ref(ref: dict | None) -> Release | None:
        """The release a snapshot names as `{project, version}` (the ontology of a profile, a pinned profile), None when it is gone."""
        if not ref:
            return None
        return (
            Release.objects.filter(project__slug=ref["project"], version=ref["version"])
            .select_related("project")
            .first()
        )

    @staticmethod
    def snapshot(project: Project) -> dict:
        """All active and deprecated resources plus project metadata, sorted by local_id (byte-stable); the releases an ontology
        builds on (`imports`, sorted, WP-137 D1); profile content for profile projects, the pinned profile release for documentation
        projects."""
        rows = Resource.objects.filter(project=project).values("local_id", "type", "status", "replaced_by", "data")
        snapshot = {
            "project": {field: getattr(project, field) for field in PROJECT_FIELDS},
            "resources": sorted(rows, key=lambda row: row["local_id"]),
        }
        if project.kind == Project.Kind.ONTOLOGY:  # what the release builds on stays what it was (ReleaseChain)
            built_on = project.imports.values_list("project__slug", "version")
            snapshot["imports"] = [{"project": slug, "version": version} for slug, version in sorted(built_on)]
        profile = Profile.objects.filter(project=project).select_related("ontology_release__project").first()
        if profile is not None:  # profile projects: class forms (ADR-0019, ADR-0028)
            ontology = profile.ontology_release
            snapshot["profile"] = {
                "class_forms": profile.class_forms,
                "default_class": profile.default_class,
                "ontology": {"project": ontology.project.slug, "version": ontology.version},
            }
        pinned = project.pinned_profile_release
        if pinned is not None:  # documentation projects: the profile the records were validated with (WP-025)
            snapshot["pinned_profile"] = {"project": pinned.project.slug, "version": pinned.version}
        return snapshot

    @staticmethod
    def _check_version(version: str) -> None:
        if not VERSION_PATTERN.fullmatch(version):
            raise Invalid(
                "Invalid version.",
                ["version: 1-50 letters, digits, '.' or '-', starting with a letter or digit"],
                field="version",
                code="release.version_invalid",
                params={"version": version[:60]},
            )

    @transaction.atomic
    def _create(self, project: Project, version: str, version_iri: str | None = None) -> Release:
        self._check_version(version)
        locked = Project.objects.select_for_update().get(pk=project.pk)  # one release at a time per project
        if locked.status == Project.Status.STAGING:
            raise Conflict("A staging project needs its first commit before a release.", code="release.staging")
        try:
            with transaction.atomic():
                release = Release.objects.create(
                    project=locked,
                    version=version,
                    snapshot=self.snapshot(locked),
                    version_iri=version_iri,
                    created_by=self.user,
                )
        except IntegrityError as exc:
            raise Conflict(
                f"Version {version!r} already exists.",
                field="version",
                code="release.version_exists",
                params={"version": version},
            ) from exc
        Project.objects.filter(pk=project.pk).update(status=Project.Status.RELEASED)
        project.status = Project.Status.RELEASED
        return release

    def create(self, project: Project, version: str) -> Release:
        """A release made by an editor/owner. Frozen projects only have their base release (read-only, ADR-0020)."""
        if project.origin == Project.Origin.FROZEN:
            raise Conflict(
                "Frozen projects are read-only; their base release is created on import.", code="release.frozen"
            )
        profile = Profile.objects.filter(project=project).first() if project.kind == Project.Kind.PROFILE else None
        if project.kind == Project.Kind.PROFILE and not (profile and any(f["fields"] for f in profile.class_forms)):
            raise Conflict(
                "A form needs at least one field before a version is published.", code="profile.empty"
            )  # WP-112 D3
        return self._create(project, version)

    def create_base(self, project: Project, version: str = "1", version_iri: str | None = None) -> Release:
        """The base release of a frozen or continued import (version from owl:versionInfo, else "1"; the file's
        owl:versionIRI is kept, ADR-0025 B2)."""
        return self._create(project, version, version_iri)

    @staticmethod
    def get(project: Project, version: str) -> Release:
        release = Release.objects.filter(project=project, version=version).first()
        if release is None:
            raise NotFound("Release not found.", code="release.not_found")
        return release

    @staticmethod
    def list(project: Project):
        return Release.objects.filter(project=project).select_related("created_by", "project")

    @staticmethod
    def latest(project: Project) -> Release | None:
        return Release.objects.filter(project=project).select_related("project").last()

    def imported(self, project: Project):
        """The releases an ontology builds on, of projects the caller can read (a later-private project is not revealed)."""
        visible = ProjectPermissions.visible_projects(self.user)
        return project.imports.filter(project__in=visible).select_related("project").order_by("project__slug")

    @classmethod
    def latest_local_ids(cls, project: Project) -> QuerySet:
        """Local ids in the project's latest release: what other projects see of it (ADR-0025 B4); a subquery."""
        latest = Release.objects.filter(project=project).order_by("-created_at").values("pk")[:1]
        return cls.local_ids(Release.objects.filter(pk=Subquery(latest)))

    @staticmethod
    def local_ids(releases: QuerySet) -> QuerySet:
        """The local ids in the snapshots of `releases` (one row: a release), unnested in PostgreSQL, so the snapshot never
        leaves the database; usable as a subquery or with `values_list`."""
        items = releases.annotate(item=Func(F("snapshot__resources"), function="jsonb_array_elements")).annotate(
            local_id=KeyTextTransform("local_id", "item")
        )
        return items.values("local_id")

    @staticmethod
    def namespace(release: Release) -> str:
        """The namespace the release was made with; slug and organisation are fixed at creation (ADR-0031 § 2, ADR-0026 C4)."""
        return release.snapshot.get("project", {}).get("namespace") or UriBuilder().conserfairy_namespace(
            release.project
        )

    @staticmethod
    def uri_in(namespace: str, local_id: str) -> str:
        """A snapshot local id as full URI: kept URIs as they are, minted ids under `namespace`."""
        return local_id if is_absolute_uri(local_id) else namespace + local_id

    @classmethod
    def resources_by_uri(cls, release: Release) -> dict[str, dict]:
        """The snapshot's resources by full URI (Q80): kept URIs as they are, minted local ids under the namespace the release was
        made with. Paths, root and target classes hold URIs, so compare them with this, never with `local_id`."""
        namespace = cls.namespace(release)
        return {cls.uri_in(namespace, row["local_id"]): row for row in release.snapshot.get("resources", [])}

    @staticmethod
    def contains(project: Project, local_id: str) -> bool:
        """Whether any release of the project contains the resource ("published", ADR-0020)."""
        return Release.objects.filter(
            project=project, snapshot__contains={"resources": [{"local_id": local_id}]}
        ).exists()
