# WP-074: Browser copies keep their base version (form designer, record drafts, merge)

Status: done

Tier: strong   ·   Depends on: WP-022, WP-024   ·   Size: M (one commit series)

## Goal
No save from the browser silently overwrites what someone else saved in the meantime. The form designer, the record editor and
the browser draft each keep the version their copy is based on (ADR-0024 A1–A3). Frontend only; no API change.

## Read first
`docs/adr/0024-writes-carry-their-base-version.md`; `docs/audit/2026-11/01-cross-cutting-correctness.md` § AUDIT-20, AUDIT-21,
AUDIT-22, AUDIT-23, AUDIT-24 (only these); `frontend/src/test/audit.test.tsx`;
`frontend/src/components/profile-editor/profile-designer.tsx` (`Designer`); `frontend/src/components/records/record-editor.tsx`
(`EditorBody`); `frontend/src/hooks/use-record-draft.ts`; `frontend/src/lib/record-drafts.ts`; `frontend/src/lib/record-merge.ts`;
`frontend/src/hooks/use-records.ts` (`useRecordSchemas`).

## Seams
- Profile query refetch (window focus, 5 min stale time) × designer state: test AUDIT-20.
- Browser draft × optimistic lock of records: test AUDIT-21.
- Record keys (`ProfileTree`: local names of properties) × merge units: test AUDIT-22.
- Re-pin by another member × cached record schemas (`staleTime: Infinity`): new test (task 5).
- Logout clears drafts (`RecordDraftStore.clearAll`, WP-024 review): must still work with the new draft format.

## Tasks
1. **Designer (AUDIT-20).** Keep `{draft, revision}` in one state, set together on load, after a save and on "Reload". When the
   profile query delivers a newer revision: draft unchanged by the user → replace both and show a one-line notice (D1); draft
   changed → keep both, so the save is sent with the old revision and the existing `ConflictDialog` handles the 409.
2. **Draft format (AUDIT-21).** `RecordDraftStore` stores `{data, base: {data, updatedAt}, savedAt}`; the base is what the editor
   loaded when the draft was started. Drafts of new records have no base. Drafts in the old format are read as before (D2).
3. **Restore = merge (AUDIT-21).** "Restore" runs `mergeRecords(draft.base.data, draft.data, loaded.data)` when the draft's base
   version differs from the loaded record's; no conflicts → merged state with the existing "merged" notice; conflicts → the existing
   `MergeDialog`. Same version → today's behaviour.
4. **Merge units (AUDIT-22).** `mergeRecords` gets the structure schema and treats a node as one unit when the schema says so
   (array, or `$ref` to `#/$defs/concept` or `#/$defs/reference`); the key-name list `VALUE_KEYS` is removed. `MergeDialog` already
   has the schema; pass it through from the editor.
5. **Form refresh after a re-pin (AUDIT-23).** `useRecordSchemas` takes the pinned version (`project.pinned_profile`) into its query
   key; when it changes under an open editor, the schemas reload, the form state stays, and a notice says the form version changed (D3).
6. **Draft offer (AUDIT-24).** While "draft found" is undecided the form is read-only (D4), so nothing typed can be lost to a later
   "Restore" and no newer input goes undrafted.
7. i18n de + en for the new notices (glossary: "form version / Formularversion"); `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- The three `it.fails` tests in `frontend/src/test/audit.test.tsx` pass as `it` (remove `.fails`), unchanged in their assertions.
- Two browsers on one profile: B saves, A's tab refetches, A changes a field and saves → conflict dialog, B's change is still there.
- A draft started before a colleague's save, restored afterwards: both changes are in the saved record, or the merge dialog asks.
- Two people change different fields of a section that contains a field named `identifier`: no conflict, both survive.
- A member re-pins while another has a record open: after the next focus the open form shows the new form version and a notice.
- `make test` and `make e2e` pass.

## Tests required
Vitest: the three audit tests; designer: clean copy replaced on newer revision with notice, changed copy kept; draft: new format
written, old format still offered, restore with equal base (plain), with newer record (merge), with conflict (dialog), logout
clears; merge: units from the schema (concept, reference, array, section with `identifier`/`text`/`uri`/`ref` fields, `@value`
nodes); schema key changes with the pinned version; form read-only while the offer is open.

## Out of scope
Backend (WP-075); autosave; real-time co-editing; merging profiles (the designer keeps reload-or-keep); record list and other
caches; the workflow patch.

## Decisions
**Answered (human, 2026-11-11):** all as recommended; D5: the package is part of the batch review of WP-075 and WP-072.

- **D1** Designer, newer revision, user has changed nothing: replace the copy with a notice. *Recommended.* Alternative: always the
  conflict dialog (one more click, nothing lost either way).
- **D2** Drafts in the old format (no base): still offered and restored as today, plus the line "older than the saved version" when
  the record was saved after the draft. *Recommended* (they disappear within days). Alternative: discard them on first load.
- **D3** Re-pin under an open record form: reload the form, keep the input, show a notice. *Recommended.* Alternative: block the
  editor until the user reloads.
- **D4** Draft offer: form read-only until "Restore" or "Discard". *Recommended.* Alternative: first keystroke discards the offer
  (loses the stored draft without asking).
- **D5** Review: the tier is `strong` (no security-sensitive path), but this is data-loss logic. Recommendation: include it in the
  batch review of WP-075 and WP-072 anyway.

## Review
2026-11-12 · Claude Opus 5.5 (batch WP-075/072/074/096; diff since `reviewed`; `docs/review-checklist.md`) · `make test` green.
No findings. Designer keeps `{draft, revision}` together; a clean copy follows a newer revision, a changed one keeps its revision
and meets the 409 dialog. Drafts store their base; restore merges when the base differs; old-format and broken drafts are read safely;
`clearAll` still works. Merge units come from the structure schema, which inlines sections and uses `$ref` only for concept/reference
(`backend/core/services/profile_schema.py`), so concept values are never split. Schemas are keyed by the pinned version and the last
complete set is kept while reloading; the form is read-only and Save disabled while the draft offer is open.
- Note: the AUDIT-20 test now clicks the renamed field before editing (a clean copy is replaced, D1); its assertion is unchanged.

Verdict: **pass**.

## Human steps
None (ADR-0024 accepted, D1–D5 answered 2026-11-11).
