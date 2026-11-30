"""Records of documentation projects (WP-024, WP-148, ADR-0003, ADR-0017, ADR-0028).

A record is a `Resource` row: `type` = its class (one of the pinned form's class forms), `local_id` = a notation like every
resource's, fixed when first saved (ADR-0031 § 1–2), `data` = nested JSON keyed by its class form's path steps (`ProfileTree`), `issues` = stored conformance findings.
Every write is checked against the class form of the **pinned** profile release: structure errors reject it, conformance problems
are stored. Writes lock the project row first and read the pin from it (ADR-0024 A4), so a write and a re-pin run one after another.
Every write rewrites the record's link rows and the linked-list issues of the records it links to (`RecordLinks`, WP-155).
Authorization is done by the caller (core/api/records.py).
"""

from datetime import datetime

from django.db import connection, transaction
from django.db.models import F

from core.models import Project, Resource
from core.services.errors import Conflict, ErrorItem, NotFound
from core.services.graph import GraphService
from core.services.identifiers import NotationGenerator
from core.services.link_inheritance import LinkInheritance
from core.services.profile_tree import TreeNode
from core.services.record_links import RecordLinks
from core.services.record_forms import FormView, PinnedProfile, check_text
from core.services.record_names import RecordNames
from core.services.releases import ReleaseService
from core.services.users import UserDirectory
from core.services.versions import BaseVersion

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
    def records(
        self,
        issues: str | None = None,
        type_iri: str | None = None,
        q: str | None = None,
        names: RecordNames | None = None,
        status: str = "active",
    ):
        """`status`: `active` (default), `deprecated` (replaced records, WP-141 D3) or `all`."""
        records = (
            Resource.objects.filter(project=self.project)
            .select_related("created_by")
            .order_by("-updated_at", "local_id")
        )
        if status != "all":
            records = records.filter(status=status)
        if type_iri:
            records = records.filter(type=type_iri)
        if q:
            records = records.filter((names or self.names()).matching(q))
        if issues == "violation":
            records = records.filter(issues__contains=[{"level": "violation"}])
        elif issues == "warning":  # warnings only (WP-213)
            records = records.filter(issues__contains=[{"level": "warning"}]).exclude(
                issues__contains=[{"level": "violation"}]
            )
        elif issues == "none":
            records = records.filter(issues=[])
        return records

    def get(self, record_id: str) -> Resource:
        record = Resource.objects.filter(project=self.project, local_id=record_id).select_related("created_by").first()
        if record is None:
            raise NotFound("Record not found.", code="record.not_found")
        return record

    def describe(self, record: Resource, names: RecordNames, linked: bool = False) -> dict:
        """`linked`: also the records of this project in its linked lists (one record, not for list pages)."""
        creator = UserDirectory.display_name(record.created_by) if record.created_by else None
        if linked and names.profile is not None:
            lists = RecordLinks(self.project, self.user).linked(record, names.profile, names.name)
        else:
            lists = None
        return {
            "id": record.local_id,
            "type": record.type,
            "data": record.data,
            "issues": record.issues,
            "label": names.name(record),
            "status": record.status,
            "replaced_by": record.replaced_by,
            "created_by": creator,
            "created_at": record.created_at,
            "updated_at": record.updated_at,
            "linked": lists,
        }

    def names(self) -> RecordNames:
        """The record names of the current pin (all empty without one)."""
        release = self.project.pinned_profile_release
        return RecordNames(PinnedProfile.of(release) if release else None)

    # --- writes ------------------------------------------------------------
    def _check(self, form: FormView, data: dict) -> list[dict]:
        check_text(data)
        return form.validator(self.user).check(data)

    def _bump_revision(self) -> None:
        Project.objects.filter(pk=self.project.pk).update(revision=F("revision") + 1)

    def _insert(self, profile: PinnedProfile, form: FormView, data: dict, notation: str | None) -> Resource:
        links = RecordLinks(self.project, self.user)
        issues = self._check(form, data) + links.list_issues(form)
        local_id = NotationGenerator().claim(self.project, notation)
        edges = links.collect(form, data, address=local_id)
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
        return record

    def _locked(self, record_id: str, loaded_at: datetime) -> Resource:
        """The record row, locked after the project; changed since `loaded_at` → 409 with the current version (D7); a replaced
        record is read-only (ADR-0031 § 4)."""
        record = Resource.objects.select_for_update().filter(project=self.project, local_id=record_id).first()
        if record is None:
            raise NotFound("Record not found.", code="record.not_found")
        if not BaseVersion.matches(record.updated_at, loaded_at):
            current = {"data": record.data, "updated_at": record.updated_at}
            raise Conflict("This record was changed by someone else.", extra={"current": current}, code="record.stale")
        if record.status == Resource.Status.DEPRECATED:
            raise Conflict("This record is no longer in use and cannot be changed.", code="record.deprecated")
        return record

    @transaction.atomic
    def create(self, data: dict, class_iri: str | None = None, notation: str | None = None) -> Resource:
        """A record of `class_iri` (none or unknown: 422 `record.class_unknown`) at `notation`, else a generated one; a taken one answers 409."""
        self._lock()
        profile = self.profile()
        record = self._insert(profile, profile.form(class_iri), data, notation)
        self._bump_revision()
        return record

    @transaction.atomic
    def update(self, record_id: str, data: dict, loaded_at: datetime) -> Resource:
        """Lock order: project row, record row, its referrers, its parents (WP-155 D7). The address never changes (ADR-0031 § 2)."""
        self._lock()
        profile = self.profile()
        record = self._locked(record_id, loaded_at)
        form, links = profile.form(record.type), RecordLinks(self.project, self.user)
        issues = self._check(form, data) + links.list_issues(form, record)
        edges = links.collect(form, data, address=record.local_id)
        parents = links.parent_ids(record)
        record.issues, record.data = issues, data
        record.save(update_fields=["data", "issues", "updated_at"])
        links.write(record, edges)
        links.refresh_parents(parents | links.parent_ids(record), profile)
        self._bump_revision()
        return record

    @transaction.atomic
    def deprecate(self, record_id: str, replaced_by: dict | None, loaded_at: datetime) -> Resource:
        """No longer in use, optionally `replaced_by` (ADR-0031 § 4): the same rules as every resource's (`LinkInheritance`);
        the linked lists of the record, its replacement and its parents are refreshed. Lock order as `update`."""
        self._lock()
        profile = self.profile()
        record = self._locked(record_id, loaded_at)
        inheritance, links = LinkInheritance(self.project), RecordLinks(self.project, self.user)
        replacement = inheritance.replacement(record, replaced_by, self.names().name(record) or record_id)
        record.status, record.replaced_by = Resource.Status.DEPRECATED, replaced_by or None
        record.save(update_fields=["status", "replaced_by", "updated_at"])
        parents = links.parent_ids(record) | {record.pk}
        if replacement is not None:
            inheritance.inherit(record, replacement, self._rewriter(profile, links))
            parents.add(replacement.pk)
        links.refresh_parents(parents, profile)
        self._bump_revision()
        return record

    @staticmethod
    def _rewriter(profile: PinnedProfile, links: RecordLinks):
        """A referrer's data with the replacement: its link rows from its class form, its data (issues stay: the same fields)."""

        def write(record: Resource, data: dict) -> None:
            edges = links.collect(profile.form(record.type), data, address=record.local_id)
            record.data = data
            record.save(update_fields=["data", "updated_at"])
            links.write(record, edges)

        return write

    @transaction.atomic
    def delete(self, record_id: str) -> None:
        self._lock()
        record = self.get(record_id)
        if ReleaseService.contains(self.project, record_id):
            raise Conflict("This record is part of a release and cannot be deleted.", code="record.released")
        # Only own linking records block and are named; other projects' links are detached (ADR-0028 § 7). A record replaced by
        # this one names it in `replaced_by`, which has no link row (WP-141).
        names = self.names()
        own = GraphService.referrers(record) | Resource.objects.filter(replaced_by={"ref": record.local_id})
        referrers = [
            ErrorItem(r.local_id, "record.linked_from", {"label": names.name(r) or r.local_id})
            for r in own.filter(project=self.project).order_by("local_id")[:50]
        ]
        if referrers:
            raise Conflict("Other records still link to this one.", referrers, code="record.referenced")
        links = RecordLinks(self.project, self.user)
        parents = links.parent_ids(record)
        GraphService.detach_foreign_links(self.project, record)
        record.delete()
        links.refresh_parents(parents, self.profile())
        self._bump_revision()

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
