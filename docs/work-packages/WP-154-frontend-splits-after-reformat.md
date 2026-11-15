# WP-154: Frontend splits after the reformat

Status: ready

Tier: cheap   ·   Depends on: WP-149   ·   Size: M (mostly moved code)

## Goal
The frontend files outside the resource editor that the WP-149 reformat pushed over the WP-084 limits, and the two components
allow-listed since WP-084 (`EditorBody`, `ThemeProvider`), are split; the `functions` and `files` allow-lists hold no frontend entry
afterwards. No visible change.

## Read first
`scripts/check_rules_allow.json` (entries naming WP-154 and the two WP-084 ones); `AGENTS.md § Engineering rules` (size limits);
`frontend/src/components/records/record-editor.tsx` (`EditorBody`); `frontend/src/components/theme-provider.tsx`;
`frontend/src/components/projects/create-project-dialog.tsx`; `frontend/src/lib/ontology-graph.ts`; `frontend/src/hooks/use-graph-edit.ts`;
`frontend/src/components/profile-editor/profile-designer.tsx` (`Designer`).

## Seams
- `record-editor` drafts and optimistic lock (ADR-0024): the logic moves into a hook unchanged; covered by `record-editor` tests and
  the draft tests in `lib/record-merge`.
- `ontology-graph.ts` ↔ `class-node.tsx` (`nodeHeight` ↔ `line-clamp-2`, STATUS): stay together in whichever module keeps
  `nodeHeight`; covered by the ontology-graph tests.
- `ThemeProvider`: theme tests (contrast per theme × mode) unchanged.
- Profile designer context (`designer-context.ts`): components keep using it; no new context here.

## Tasks
1. Split until `check_rules.py` passes without WP-154 entries (Prepare count after the reformat): `profile-editor/add-field-dialog.tsx`
   (`AddFieldBody`), `binding-editor.tsx` (`BindingRow`), `profile-designer.tsx` (`Designer`); `projects/create-project-dialog.tsx`
   (file and component); `record-form/scalar-field.tsx` (`ScalarField`); `records/record-editor.tsx` (file, `EditorBody`);
   `theme-provider.tsx` (`ThemeProvider`); `hooks/use-graph-edit.ts` (`useGraphEdit`); `lib/ontology-graph.ts` (file).
   Logic goes into hooks; sub-components only where a part has its own state or is reused (AGENTS.md).
2. Remove the entries from `scripts/check_rules_allow.json`; `CHANGELOG.md`.

## Acceptance criteria
- `python3 scripts/check_rules.py` passes; the allow-list has no frontend entry.
- Same number of frontend tests before and after, all passing; `npm run typecheck && npm run lint && npm run format:check` pass.

## Tests required
None new unless a new hook carries logic that its component's tests do not reach (then a hook test).

## Out of scope
Resource editor (WP-153); behaviour or text changes.

## Decisions
None open (split decided in WP-149 D1, human, 2026-11-15).

## Human steps
None.

## Result
