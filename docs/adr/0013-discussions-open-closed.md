# ADR-0013: Discussions — open/closed threads and change suggestions

Status: accepted (2026-11-05)

## Decision
- `Annotation` roots (comments and change suggestions) have `status` `open|closed` and an `outcome` (`accepted|rejected|withdrawn|resolved`, nullable),
  `closed_by`, `closed_at`, `deleted_at`, `deleted_by`. Replies have no own status.
- Accepting a suggestion applies the patch and closes it (`accepted`); rejecting closes it (`rejected`); the author may withdraw an own open suggestion (`withdrawn`).
- Owners and editors can close any ordinary thread (`resolved`) and reopen it. Closing a root closes the whole thread below it; replies to a closed
  thread are disabled until it is reopened.
- Views: (1) concept detail view shows the threads and suggestions of that concept; (2) a project-wide **discussion view** lists threads sorted by
  latest activity with filters open/closed, comment/suggestion, target concept and author (replaces the legacy comment history).
- **Deletion.** Authors can delete their own ordinary comments, owners/editors can delete any comment. Deletion is soft: body, author display and patch are
  purged, the row stays. A deleted comment with replies shows "[removed]" to keep the thread; without replies it disappears from the lists. Its IRI answers 410.
  Suggestions are not deleted but withdrawn (`withdrawn`, stays visible in history).
- Editing comments: backlog.
- Ontology projects use the same mechanism on classes and properties.

## Consequences
- Domain model: `Annotation.status` is `open|closed` for roots (not only for `editing`), plus `outcome`.
