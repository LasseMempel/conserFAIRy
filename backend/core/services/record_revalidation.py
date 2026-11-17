"""Records against a profile release before a (re-)pin (D3, WP-100, WP-024): which records fit, and their issues afterwards."""

from core.models import Project, Release, Resource
from core.services.errors import Conflict, ErrorItem
from core.services.record_fit import FitReport, ProfileFit
from core.services.record_forms import PinnedProfile
from core.services.record_links import RecordLinks
from core.services.record_names import RecordNames


class RecordRevalidation:
    def __init__(self, project: Project, user=None):
        self.project = project
        self.user = user if getattr(user, "is_authenticated", False) else None

    def run(self, release: Release, dry_run: bool = False) -> FitReport:
        """Which records fit the class form of their type in `release`. Unless `dry_run`, every record must fit (409 naming
        them, nothing changes); then the stored issues are recomputed. Record data and types are never changed. Callers run this
        inside the pin transaction, holding the project lock."""
        current = self.project.pinned_profile_release
        names = RecordNames(
            PinnedProfile.of(current) if current else None
        )  # names as the users know them: the current pin
        records = list(Resource.objects.filter(project=self.project).order_by("local_id"))
        target = PinnedProfile.of(release)
        fit = ProfileFit(target, PinnedProfile.of(current) if current else None, self.user)
        report, issues = fit.check(records, names.name)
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
