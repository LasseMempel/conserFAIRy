# WP-097: Other projects see a vocabulary's released concepts only

Status: draft

Tier: strong   ·   Depends on: WP-018, WP-023   ·   Size: S (one commit series)

## Goal
Pickers, binding checks and search of other projects offer the concepts of a vocabulary's latest release; unpublished concepts stay
inside their own project (ADR-0025 B4, B6).

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B4, B6 and the B4 details); `backend/core/services/sources/internal.py`
(`_concepts`, `_offered`); `backend/core/services/releases.py` (`contains`); `frontend/src/components/profile-editor/binding-editor.tsx`.

## Tasks
1. `InternalAdapter`: offered = concepts contained in the latest release (ever released), with current labels and status; deprecated
   ones not offered (B4 detail).
   One query (no per-concept release lookup).
2. A vocabulary without a release is not offered to other projects; its source says so (`published: false`), the binding editor shows
   "not published yet" (i18n de + en, glossary).
3. Binding checks (`BindingChecker`) use the same set, so a value outside the latest release gets the existing warning.
4. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- A concept added after the last release is not found by the picker of a documentation project; after the next release it is.
- A concept deprecated in the working copy is not offered; records holding it get the existing warning.
- Search speed on the seed thesaurus stays within the existing test budget.

## Tests required
Adapter (released, unreleased, deprecated, no release); binding check; speed test on the seed; vitest for "not published yet".

## Out of scope
Choosing a specific vocabulary version in a binding (not planned, B6); release snapshot search.

## Human steps
Decide the B4 "released concepts" detail (Q74 c); unreleased vocabularies are not offered (decided).
