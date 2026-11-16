"""Records of documentation projects (WP-024, ADR-0003, ADR-0017).

A record is a `Resource` row: `type` = the class of the profile's default class form, `local_id` = UUID4, `data` = nested JSON keyed by the profile's path
steps (`ProfileTree`), `issues` = stored conformance findings. Every write is checked against the **pinned** profile release: structure
errors reject it, conformance problems are stored. Writes lock the project row first and read the pin from it (ADR-0024 A4), so a
write and a re-pin run one after another. Authorization is done by the caller (core/api/records.py).
"""

import uuid
from dataclasses import dataclass
from datetime import datetime

from django.db import connection, transaction
from django.db.models import F

from core.models import Project, Release, Resource
from core.schemas.fields import clean_text
from core.schemas.profiles import class_form
from core.services.errors import Conflict, ErrorItem, Invalid, NotFound
from core.services.profile_tree import ProfileTree, TreeNode
from core.services.record_fit import FitReport, RecordFit
from core.services.record_validation import RecordValidator
from core.services.releases import ReleaseService
from core.services.users import UserDirectory
from core.services.versions import BaseVersion

LABEL_MAX = 200
SUGGESTIONS = 20


@dataclass
class PinnedProfile:
    """The profile content of a release (snapshot), as records are validated and rendered against it."""

    release: Release
    class_uri: str
    fields: list[dict]
    groups: list[dict]

    @classmethod
    def of(cls, release: Release) -> "PinnedProfile":
        """The default class form only (records of other classes: WP-148)."""
        content = release.snapshot.get("profile")
        if content is None:
            raise Conflict("This release has no profile.", code="release.no_profile")
        form = class_form(content)
        return cls(release, form["class"], form["fields"], form["groups"])

    def tree(self) -> ProfileTree:
        return ProfileTree(self.fields)


def label_keys(tree: ProfileTree) -> list[str] | None:
    """Keys to the label value (D5): the first field in profile order that is a single text field outside sections and repeats."""

    def walk(node: TreeNode, keys: list[str]):
        for child in node.ordered():
            if child.repeat or child.section:
                continue
            f = child.field
            if f and f["value_kind"] == "text" and not child.children and f.get("widget") in ("text", "textarea"):
                return keys + [child.key]
            found = walk(child, keys + [child.key])
            if found:
                return found
        return None

    return walk(tree.root, [])


def _check_text(value, at: str = "") -> None:
    """ADR-0018: every string in a record is normalized text without control characters (lengths: the structure schema)."""
    if isinstance(value, str):
        try:
            clean_text(value)
        except ValueError as exc:
            item = ErrorItem(
                f"{at or '/'}: {exc}",
                getattr(exc, "type", None),
                {"field": at or "/", **(getattr(exc, "context", None) or {})},
            )
            raise Invalid("Invalid record data.", [item], code="record.invalid") from None
    elif isinstance(value, dict):
        for key, item in value.items():
            _check_text(key, at)
            _check_text(item, f"{at}/{key}")
    elif isinstance(value, list):
        for index, item in enumerate(value):
            _check_text(item, f"{at}/{index}")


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

    def _validator(self, profile: PinnedProfile) -> RecordValidator:
        return RecordValidator(profile.fields, profile.groups, self.user)

    # --- reads -------------------------------------------------------------
    def records(self, issues: str | None = None, type_iri: str | None = None):
        records = (
            Resource.objects.filter(project=self.project)
            .select_related("created_by")
            .order_by("-updated_at", "local_id")
        )
        if type_iri:
            records = records.filter(type=type_iri)
        if issues == "warning":
            records = records.filter(issues__contains=[{"level": "warning"}])
        elif issues == "info":
            records = records.filter(issues__contains=[{"level": "info"}]).exclude(
                issues__contains=[{"level": "warning"}]
            )
        elif issues == "none":
            records = records.filter(issues=[])
        return records

    def get(self, record_id: str) -> Resource:
        record = Resource.objects.filter(project=self.project, local_id=record_id).select_related("created_by").first()
        if record is None:
            raise NotFound("Record not found.", code="record.not_found")
        return record

    @staticmethod
    def label(record: Resource, keys: list[str] | None) -> str | None:
        value = record.data
        for key in keys or []:
            value = value.get(key) if isinstance(value, dict) else None
        if isinstance(value, dict):  # a field with inner steps keeps its own value under "@value"
            value = value.get("@value")
        return str(value)[:LABEL_MAX] if value not in (None, "") else None

    def describe(self, record: Resource, keys: list[str] | None) -> dict:
        creator = UserDirectory.display_name(record.created_by) if record.created_by else None
        return {
            "id": record.local_id,
            "type": record.type,
            "data": record.data,
            "issues": record.issues,
            "label": self.label(record, keys),
            "created_by": creator,
            "created_at": record.created_at,
            "updated_at": record.updated_at,
        }

    def label_keys(self) -> list[str] | None:
        release = self.project.pinned_profile_release
        return label_keys(PinnedProfile.of(release).tree()) if release else None

    # --- writes ------------------------------------------------------------
    def _check(self, profile: PinnedProfile, data: dict) -> list[dict]:
        _check_text(data)
        return self._validator(profile).check(data)

    def _bump_revision(self) -> None:
        Project.objects.filter(pk=self.project.pk).update(revision=F("revision") + 1)

    @transaction.atomic
    def create(self, data: dict) -> Resource:
        self._lock()
        profile = self.profile()
        issues = self._check(profile, data)
        record = Resource.objects.create(
            project=self.project,
            type=profile.class_uri,
            local_id=str(uuid.uuid4()),
            data=data,
            issues=issues,
            created_by=self.user,
        )
        self._bump_revision()
        return record

    @transaction.atomic
    def update(self, record_id: str, data: dict, loaded_at: datetime) -> Resource:
        """Optimistic lock (D7): a record changed since `loaded_at` answers 409 with the current version for a client-side merge.
        Lock order: project row, then record row (as every other path that locks both)."""
        self._lock()
        profile = self.profile()
        record = Resource.objects.select_for_update().filter(project=self.project, local_id=record_id).first()
        if record is None:
            raise NotFound("Record not found.", code="record.not_found")
        if not BaseVersion.matches(record.updated_at, loaded_at):
            current = {"data": record.data, "updated_at": record.updated_at}
            raise Conflict("This record was changed by someone else.", extra={"current": current}, code="record.stale")
        record.issues = self._check(profile, data)
        record.data = data
        record.save(update_fields=["data", "issues", "updated_at"])
        self._bump_revision()
        return record

    @transaction.atomic
    def delete(self, record_id: str) -> None:
        self._lock()
        record = self.get(record_id)
        if ReleaseService.contains(self.project, record_id):
            raise Conflict("This record is part of a release and cannot be deleted.", code="record.released")
        record.delete()
        self._bump_revision()

    def revalidate(self, release: Release, dry_run: bool = False) -> FitReport:
        """Before a (re-)pin (D3, WP-100): which records fit the structure of `release`. Unless `dry_run`, every record must fit
        (409 naming them, nothing changes); then the stored issues are recomputed and the type follows the new default class (Q57).
        Record data is never changed. Callers run this inside the pin transaction, holding the project lock."""
        profile = PinnedProfile.of(release)
        current = self.project.pinned_profile_release
        old_fields = PinnedProfile.of(current).fields if current else None
        keys = self.label_keys()  # labels as the users know them: the current pin
        records = list(Resource.objects.filter(project=self.project).order_by("local_id"))
        fit = RecordFit(profile.fields, profile.groups, old_fields, self.user)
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
        for record, found in zip(records, issues, strict=True):
            record.type, record.issues = profile.class_uri, found
        Resource.objects.bulk_update(records, ["type", "issues"], batch_size=500)
        return report

    # --- identifier suggestions (D4) ---------------------------------------
    def identifiers(self, class_iri: str, term: str) -> list[str]:
        """Identifiers already used in reference fields with target class `class_iri`, matched by substring or pg_trgm similarity.

        Parameterized raw SQL ranks the in-memory list: an allowed exception for pg_trgm search helpers (AGENTS.md, Q45)."""
        used: set[str] = set()
        tree = self.profile().tree()
        for data in Resource.objects.filter(project=self.project).values_list("data", flat=True):
            self._collect(tree.root, data, class_iri, used)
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
