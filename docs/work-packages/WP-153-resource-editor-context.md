# WP-153: Resource editor context

Status: done

Tier: strong   ·   Depends on: WP-149   ·   Size: M

## Goal
The props that every level of the resource editor hands down unchanged (`slug`, `context: FieldContext`, `terms`, `refs`, `builtOn`)
come from one React context, and the components the WP-149 reformat pushed over the limits are split; their allow-list entries go.
No visible change.

## Read first
`scripts/check_rules_allow.json` (entries naming WP-153); `frontend/src/components/resources/resource-detail.tsx` (`Props`, `Shared`,
`ResourceDetail`); `frontend/src/components/resources/edit/shaped-forms.tsx` (`Props`); `.../edit/resource-form.tsx`;
`.../edit/registry-form.tsx` (`RegistryForm`); `.../edit/field-input.tsx` (`FieldInput`); `frontend/src/components/vocabulary/editable-cell.tsx`
(`CellEditor`); prior art: `frontend/src/components/record-form/form-context.tsx`.

## Seams
- `FieldContext` is also built per call site with overrides (`self`, `reverse` in `resource-detail` and `replace-property`, a
  one-language context in `editable-cell`): the context carries the shared part, call sites that override keep passing the
  override explicitly (a nested provider or a prop, implementer's choice, named in Result). Covered by the existing
  `resource-detail`, `replace-property` and `editable-cell` tests.
- Vocabulary table (`editable-cell`) and ontology editor share `FieldInput`/`RegistryForm`: both must provide the context; a component
  rendered without a provider fails loudly in tests (hook throws), not silently with empty terms.
- TanStack Query keys and cache: unchanged (no hook moves its query).
- Tests that render these components alone need the provider: one helper in `src/test/` instead of per-test wrappers.

## Tasks
1. `components/resources/edit/editor-context.tsx` (new): `EditorProvider`, `useEditor()` with `slug`, `context`, `terms`, `refs`,
   `builtOn`; throws outside a provider.
2. `ResourceDetail` provides it; `Existing`, `NewEntry`, `ResourceForm`, `PropertyForm`, `ClassForm`, `EntryForm`, `RegistryForm`,
   `FieldInput`, `ReplaceProperty`, `ValueSummary` read from it instead of props where the value is the shared one.
3. `EditableCell` provides it for the vocabulary table.
4. Splits until `check_rules.py` passes without WP-153 entries: `resource-detail.tsx` (file), `PropertyForm`, `RegistryForm`,
   `FieldInput`, `CellEditor` (logic into hooks next to them, `use-…` files in the same folder or `src/hooks/`).
5. Test helper `renderInEditor()` in `src/test/render.tsx`; adapt the tests of the changed components.
6. `CHANGELOG.md`.

## Acceptance criteria
- `python3 scripts/check_rules.py` passes with no allow-list entry naming WP-153.
- Same number of frontend tests before and after, all passing; `npm run typecheck && npm run lint && npm run format:check` pass.
- `grep -n "terms={terms}" frontend/src/components/resources` finds no pass-through left.

## Tests required
`editor-context` test: `useEditor` outside a provider throws. Existing tests of the changed components keep their assertions.

## Out of scope
The other frontend splits (WP-154); behaviour or text changes; moving queries.

## Decisions
None open (split decided in WP-149 D1, human, 2026-11-15).

## Human steps
None.

## Result
- Task 1: `edit/editor-context.tsx` has the components `EditorProvider` and `FieldScope`; the context object and the hooks
  `useEditor()` / `useTerms()` live in `edit/use-editor.ts` (ESLint `react-refresh/only-export-components` forbids hooks next to
  components). `Editor` = `slug`, `context: FieldContext`, `refs` (= `context.refs`), optional `terms` and `builtOn` (the vocabulary
  table and the header form have neither). `useTerms` throws when there are no term classes (class and property forms).
- Overrides (Seams): nested provider `FieldScope override={...}` merges into the enclosing field context: `self`/`reverse` in
  `Existing`, `self: null, reverse: undefined` in `ReplaceProperty`; the vocabulary cell provides its own one-language context.
- Task 2: `Existing`, `NewEntry`, `ResourceForm`, `EntryForm`, `PropertyForm`, `ClassForm`, `RegistryForm`, `FieldInput`,
  `ReplaceProperty` and also `ValueTypeChoice` (it got `slug`/`terms`/`context` from `PropertyForm`) read the editor. `ValueSummary`
  keeps its props: `property-table` renders it outside any editor; `ResourceBody` passes `editor.terms`. Also changed as direct
  reader: `project/header-panel.tsx` wraps its `RegistryForm` in an `EditorProvider` (no terms, no references).
- Task 4: `Body` → `resources/resource-body.tsx` (`ResourceBody`, 127 lines; `resource-detail.tsx` 212); `FieldInput` dispatches to
  `LangField` / `RefField` / `PlainField`; `RegistryForm` state → `edit/use-registry-form.ts` (`useRegistryForm`, `Stored` type
  moved there); `PropertyForm` and `ClassForm` share `useShapeValue` (`edit/use-shape-value.ts`, with `entryOf`, `rootIn`,
  `withoutKey`) instead of two copies of the follow-the-version state; `CellEditor` → `vocabulary/use-cell-edit.ts`.
- Task 5: `renderInEditor()` in `src/test/render.tsx`; no existing test rendered these components alone (they render
  `ResourceDetail` or `ConceptTable`), so no test needed adapting.
- Tests: 557 before, 560 after (3 new in `edit/editor-context.test.tsx`), all passing; typecheck, lint, format check and
  `check_rules.py` pass. The acceptance grep finds one line: the `EditorProvider` in `ResourceDetail`, which is the source of the
  value, not a pass-through.
