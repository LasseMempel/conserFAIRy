# WP-153: Resource editor context

Status: ready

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
