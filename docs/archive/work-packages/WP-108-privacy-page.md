# WP-108: Privacy page and data minimisation

Status: done

Tier: strong + review (login adapter, rendering of legal text)   ·   Depends on: WP-005, WP-073   ·   Size: M

## Goal
The app has its own privacy page (de + en) at `/privacy`, reachable without signing in, linked from the footer and the login page.
The ORCID login keeps only the iD, the name and the optional email; the rest of the public ORCID record is no longer stored. Q6.

## Read first
`docs/archive/decided-questions.md § Q6`, `docs/adr/0018-*.md`, `docs/adr/0023-*.md`, `backend/users/adapters.py`,
`frontend/src/themes/index.ts` (credits), `frontend/src/components/app-footer.tsx`, `frontend/src/App.tsx`, the login page component.

## Seams
- `SocialAccount.extra_data` is read only by `users/adapters.py` (`orcid_name`) → trimming keeps `person.name`; adapter test.
- allauth's `get_profile_url` reads `orcid-identifier` → kept; test that the profile URL still resolves.
- Footer and login page render per theme (`themes/index.ts` credits) → test per theme.

## Tasks
1. `users/adapters.py`: after `_sync`, reduce `sociallogin.account.extra_data` to `orcid-identifier` and `person.name` (allauth fetches
   the whole public record, `/v3.0/<iD>/record`; `get_profile_url` needs `orcid-identifier`). Data migration in `users` trims existing
   `SocialAccount.extra_data` rows the same way.
2. Privacy text per theme, as structured data, not HTML: `frontend/src/themes/<theme>/privacy.{de,en}.json` (sections of heading, plain
   paragraphs, lists and links as `{label, href}`), plus `approvedOn` (date or `null`). Content for `nfdi4objects` from the fact list in
   § Q6: controller (LEIZA, contact of the data protection officer), account data, ORCID sign-in (ORCID Inc., USA; scope
   `/authenticate`), visibility of names in member lists, authorship of created content (anonymous after deletion), cookies (session and
   CSRF only, necessary), browser storage (theme, view preferences, unsaved drafts; never sent), no third parties in the browser,
   server-side requests to vocabulary sources, server logs and their retention (14 days, WP-106), personal data typed into records, how
   to request access or deletion (site admins), rights under GDPR. Legal basis and DPO contact as placeholders for the DPO.
3. `src/pages/PrivacyPage.tsx` at `/privacy` (public, no login), rendered by a component that only maps the JSON to elements (no
   `dangerouslySetInnerHTML`); while `approvedOn` is `null` the page shows "Draft — not yet approved". Themes without a privacy text keep
   the external `credits.privacy` link (neutral theme: none).
4. Footer: the privacy link goes to `/privacy` when the theme has a text; the imprint stays the LEIZA link (P1). Login page: one line
   "Sign-in with ORCID — privacy notice" with the link (P6). UI strings through i18n.
5. `docs/install.md`: where the privacy text lives and that a new instance needs its own approved text.

## Acceptance criteria
- After an ORCID login the stored `extra_data` holds only `orcid-identifier` and `person.name`; the display name still syncs.
- `/privacy` loads signed out in de and en; footer and login page link to it; the draft note shows until `approvedOn` is set.
- Neutral theme: no `/privacy` link unless `credits.privacy` is set.

## Tests required
Adapter test (extra_data trimmed, name synced), migration test on an existing row; page renders both languages, links are plain anchors,
draft note on/off; footer and login link per theme; no-technical-text test for the page (ADR-0023).

## Out of scope
Self-service account deletion (later), cookie banner (none needed if the DPO confirms), the imprint (LEIZA's).

## Review focus
No HTML injection path from the JSON; `extra_data` trimming cannot break login or the ORCID iD check; migration is reversible or
harmless.

## Decisions
Decided (human, 2026-11-13): build now with the drafted text; the page shows "Draft — not yet approved" until the data protection officer approves
and `approvedOn` is set. Log retention per Q84 (decided): the size cap stays, described as "at most 14 days".

## Human steps
Send the drafted text to the LEIZA data protection officer; fill in legal basis and contact; set `approvedOn` once approved — before the
production launch.

## Review
2026-11-13 · Claude Opus 5.5 (fresh session), batch B′ review per `docs/review-checklist.md` on `reviewed..HEAD`; `make tested` confirms the batch-end run.
- Scope and criteria: adapter trims on signup (`populate_user`) and on every login of an existing user (`pre_social_login` after
  allauth's lookup stored the full record, so the second save wins); `get_profile_url` keeps `orcid-identifier`; display name sync
  reads `person.name`, kept. Migration 0002 trims existing rows, reverse no-op (harmless). Page, footer and sign-in links per theme
  tested; neutral theme without link.
- Review focus: no HTML path — `PrivacyText` maps blocks to elements, links only through `safeLinkUrl` (http(s), `mailto:`),
  anything else renders as text. Trimming cannot break login: allauth matches accounts by `uid`, not `extra_data`.
- Finding F1 of WP-080 touched this package's text: the privacy notice now mentions the hashed throttle value (de + en).
- Note (open, Q88): migration 0002 imports `users.adapters.kept_record`; a later change of that function would change what the
  historic migration does.
- Human steps unchanged: DPO fills the placeholders and sets `approvedOn` before launch.
- Verdict: **pass**.
