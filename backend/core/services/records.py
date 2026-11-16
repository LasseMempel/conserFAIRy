"""Records of documentation projects (WP-024, WP-148, ADR-0003, ADR-0017, ADR-0028).

A record is a `Resource` row: `type` = its class (one of the pinned form's class forms), `local_id` = its address `<word>/<id>`
(`RecordAddress`), `data` = nested JSON keyed by its class form's path steps (`ProfileTree`), `issues` = stored conformance findings.
Every write is checked against the class form of the **pinned** profile release: structure errors reject it, conformance problems
are stored. Writes lock the project row first and read the pin from it (ADR-0024 A4), so a write and a re-pin run one after another.
Every write rewrites the record's link rows and the linked-list issues of the records it links to (`RecordLinks`, WP-155).
Authorization is done by the caller (core/api/records.py).
"""

from datetime import datetime

from django.db import connection, transaction
from django.db.models import F, Q
from django.db.models.fields.json import KeyTextTransform, KeyTransform
from django.db.models.lookups import IContains

from core.models import Project, Release, Resource
from core.services.errors import Conflict, ErrorItem, NotFound
from core.services.graph import GraphService
from core.services.profile_tree import TreeNode
from core.services.record_addresses import RecordAddress
from core.services.record_fit import FitReport, ProfileFit
from core.services.record_links import RecordLinks
from core.services.record_forms import FormView, PinnedProfile, check_text
from core.services.releases import ReleaseService
from core.services.users import UserDirectory
from core.services.versions import BaseVersion

LABEL_MAX = 200
SUGGESTIONS = 20


class RecordService:
    def __init__(self, project: Project, user=None):
        if project.kind != Project.Kind.DOCUMENTATION:
            raise NotFound("Only documentation projects have records.", code="record.not_documentation")
        self.project = project
        self.user = user if getattr(user, "is_authenticated", False) else None

    # --- profile -----------------------------------------------------------
    def _lock(self) -> None:
        """ADR-0024 A4: the first statement of every write. The pin is read from the locked row, never from the instance the
        caller loaded before the transaction (a re-pin may have committed in between)."""
        self.project = Project.objects.select_for_update().get(pk=self.project.pk)

    def profile(self) -> PinnedProfile:
        release = self.project.pinned_profile_release
        if release is None:
            raise Conflict("Pin a profile release before documenting records.", code="record.no_pin")
        return PinnedProfile.of(release)

    # --- reads -------------------------------------------------------------
    def records(self, issues: str | None = None, type_iri: str | None = None, q: str | None = None):
        records = (
            Resource.objects.filter(project=self.project)
            .select_related("created_by")
            .order_by("-updated_at", "local_id")
        )
        if type_iri:
            records = records.filter(type=type_iri)
        if q:
            records = records.filter(self._matching(q))
        if issues == "warning":
            records = records.filter(issues__contains=[{"level": "warning"}])
        elif issues == "info":
            records = records.filter(issues__contains=[{"level": "info"}]).exclude(
                issues__contains=[{"level": "warning"}]
            )
        elif issues == "none":
            records = records.filter(issues=[])
        return records

    def _matching(self, q: str) -> Q:
        """D9: the address, or the name (label field of the record's class form) contains `q`; ORM lookups only."""
        found = Q(local_id__icontains=q)
        for cls, keys in self.label_keys().items():
            if keys:
                value = "data"
                for key in keys[:-1]:
                    value = KeyTransform(key, value)
                found |= Q(type=cls) & Q(IContains(KeyTextTransform(keys[-1], value), q))
        return found

    def get(self, record_id: str) -> Resource:
        record = Resource.objects.filter(project=self.project, local_id=record_id).select_related("created_by").first()
        if record is None:
            raise NotFound("Record not found.", code="record.not_found")
        return record

    @staticmethod
    def label(record: Resource, keys: dict[str, list[str] | None]) -> str | None:
        value = record.data
        for key in keys.get(record.type) or []:
            value = value.get(key) if isinstance(value, dict) else None
        if isinstance(value, dict):  # a field with inner steps keeps its own value under "@value"
            value = value.get("@value")
        return str(value)[:LABEL_MAX] if value not in (None, "") else None

    def describe(self, record: Resource, keys: dict[str, list[str] | None], linked: bool = False) -> dict:
        """`linked`: also the records of this project in its linked lists (one record, not for list pages)."""
        creator = UserDirectory.display_name(record.created_by) if record.created_by else None
        release = self.project.pinned_profile_release
        if linked and release is not None:
            lists = RecordLinks(self.project, self.user).linked(
                record, PinnedProfile.of(release), lambda child: self.label(child, keys)
            )
        else:
            lists = None
        return {
            "id": record.local_id,
            "type": record.type,
            "data": record.data,
            "issues": record.issues,
            "label": self.label(record, keys),
            "created_by": creator,
            "created_at": record.created_at,
            "updated_at": record.updated_at,
            "linked": lists,
        }

    def label_keys(self) -> dict[str, list[str] | None]:
        """Label keys per class of the current pin (empty without one)."""
        release = self.project.pinned_profile_release
        return PinnedProfile.of(release).label_keys() if release else {}

    # --- writes ------------------------------------------------------------
    def _check(self, form: FormView, data: dict) -> list[dict]:
        check_text(data)
        return form.validator(self.user).check(data)

    def _bump_revision(self) -> None:
        Project.objects.filter(pk=self.project.pk).update(revision=F("revision") + 1)

    @transaction.atomic
    def create(self, data: dict, class_iri: str | None = None) -> Resource:
        """A record of `class_iri` (default: the default class) at its address (D6, D13); a taken address answers 409."""
        self._lock()
        profile, links = self.profile(), RecordLinks(self.project, self.user)
        form = profile.form(class_iri)
        issues = self._check(form, data) + links.list_issues(form)
        edges = links.collect(form, data)
        local_id = RecordAddress.build(form.word, form.identifier_field, data)
        if (
            RecordAddress.reserved(local_id)
            or Resource.objects.filter(project=self.project, local_id=local_id).exists()
        ):
            raise Conflict(
                f"The address {local_id} is already taken; change the identifier.",
                field="data",
                code="record.address_taken",
                params={"address": local_id},
            )
        record = Resource.objects.create(
            project=self.project,
            type=form.class_uri,
            local_id=local_id,
            data=data,
            issues=issues,
            created_by=self.user,
        )
        links.write(record, edges)
        links.refresh_parents(links.parent_ids(record), profile)
        self._bump_revision()
        return record

    @transaction.atomic
    def update(self, record_id: str, data: dict, loaded_at: datetime) -> Resource:
        """Optimistic lock (D7): a record changed since `loaded_at` answers 409 with the current version for a client-side merge.
        Lock order: project row, then record row, then the rows of its parents (WP-155 D7). The address stays (WP-141)."""
        self._lock()
        profile = self.profile()
        record = Resource.objects.select_for_update().filter(project=self.project, local_id=record_id).first()
        if record is None:
            raise NotFound("Record not found.", code="record.not_found")
        if not BaseVersion.matches(record.updated_at, loaded_at):
            current = {"data": record.data, "updated_at": record.updated_at}
            raise Conflict("This record was changed by someone else.", extra={"current": current}, code="record.stale")
        form, links = profile.form(record.type), RecordLinks(self.project, self.user)
        edges = links.collect(form, data)
        parents = links.parent_ids(record)
        record.issues = self._check(form, data) + links.list_issues(form, record)
        record.data = data
        record.save(update_fields=["data", "issues", "updated_at"])
        links.write(record, edges)
        links.refresh_parents(parents | links.parent_ids(record), profile)
        self._bump_revision()
        return record

    @transaction.atomic
    def delete(self, record_id: str) -> None:
        self._lock()
        record = self.get(record_id)
        if ReleaseService.contains(self.project, record_id):
            raise Conflict("This record is part of a release and cannot be deleted.", code="record.released")
        # Only own linking records block and are named; other projects' links are detached (ADR-0028 § 7).
        keys = self.label_keys()
        referrers = [
            ErrorItem(r.local_id, "record.linked_from", {"label": self.label(r, keys) or r.local_id})
            for r in GraphService.referrers(record).filter(project=self.project).order_by("local_id")[:50]
        ]
        if referrers:
            raise Conflict("Other records still link to this one.", referrers, code="record.referenced")
        links = RecordLinks(self.project, self.user)
        parents = links.parent_ids(record)
        GraphService.detach_foreign_links(self.project, record)
        record.delete()
        links.refresh_parents(parents, self.profile())
        self._bump_revision()

    def revalidate(self, release: Release, dry_run: bool = False) -> FitReport:
        """Before a (re-)pin (D3, WP-100): which records fit the class form of their type in `release`. Unless `dry_run`, every
        record must fit (409 naming them, nothing changes); then the stored issues are recomputed. Record data and types are never
        changed. Callers run this inside the pin transaction, holding the project lock."""
        current = self.project.pinned_profile_release
        keys = self.label_keys()  # labels as the users know them: the current pin
        records = list(Resource.objects.filter(project=self.project).order_by("local_id"))
        target = PinnedProfile.of(release)
        fit = ProfileFit(target, PinnedProfile.of(current) if current else None, self.user)
        report, issues = fit.check(records, lambda record: self.label(record, keys))
        if dry_run:
            return report
        if not report.fits:
            failed = [
                ErrorItem(
                    f"{e['id']} ({e['label'] or '-'}): {e['errors'][0]}",
                    "record.does_not_fit",
                    {"label": e["label"] or e["id"]},
                )
                for e in report.not_fitting
            ]
            raise Conflict(
                "Some records do not fit the structure of this profile release.",
                failed,
                extra={"report": report.as_dict()},
                code="record.not_fitting",
            )
        links = RecordLinks(self.project, self.user)
        links.rewrite(records, target)  # first all rows, then the linked-list issues that read them
        for record, found in zip(records, issues, strict=True):
            record.issues = found + links.list_issues(target.form(record.type), record)
        Resource.objects.bulk_update(records, ["issues"], batch_size=500)
        return report

    # --- identifier suggestions (D4) ---------------------------------------
    def identifiers(self, class_iri: str, term: str) -> list[str]:
        """Identifiers already used in reference fields with target class `class_iri`, matched by substring or pg_trgm similarity.

        Parameterized raw SQL ranks the in-memory list: an allowed exception for pg_trgm search helpers (AGENTS.md, Q45)."""
        used: set[str] = set()
        forms = self.profile().forms
        for cls, data in Resource.objects.filter(project=self.project).values_list("type", "data"):
            if cls in forms:
                self._collect(forms[cls].tree.root, data, class_iri, used)
        if not used:
            return []
        needle = term.lower()
        pattern = "%" + needle.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT v FROM unnest(%s::text[]) AS v"
                " WHERE lower(v) LIKE %s OR similarity(lower(v), %s) > 0.2"
                " ORDER BY (lower(v) LIKE %s) DESC, similarity(lower(v), %s) DESC, v LIMIT %s",
                [sorted(used), pattern, needle, pattern, needle, SUGGESTIONS],
            )
            return [row[0] for row in cursor.fetchall()]

    def _collect(self, node: TreeNode, value, class_iri: str, used: set[str]) -> None:
        if not isinstance(value, dict):
            return
        for child in node.ordered():
            item = value.get(child.key)
            for entry in item if child.repeat and isinstance(item, list) else [item]:
                if not isinstance(entry, dict):
                    continue
                f = child.field
                if (
                    f
                    and f.get("nesting") == "reference"
                    and f.get("target_class") == class_iri
                    and "identifier" in entry
                ):
                    used.add(str(entry["identifier"]))
                self._collect(child, entry, class_iri, used)
