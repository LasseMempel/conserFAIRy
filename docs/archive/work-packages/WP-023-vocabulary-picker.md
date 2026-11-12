# WP-023: VocabularyPicker component

Status: done

Tier: strong   ·   Depends on: WP-018, WP-019, WP-020   ·   Size: M

## Goal
One reusable `VocabularyPicker` lets a user fill a concept field from its bindings: debounced search, lazy tree restricted to the binding's
roots, path of the chosen concept, manual URI entry and free text. WP-024 plugs it into the record form in place of the spike's `ConceptPicker` slot.

## Read first
`docs/adr/0008-vocabulary-sources-and-bindings.md` § Decision (Value shape, Bindings, Value display, Picker); `docs/adr/0021-free-text-concept-values.md`
§ Decision; `docs/domain-model.md` § Profiles and records (bindings), § Resource data format (concept values); `docs/archive/spikes/wp-019.md` § Recommendation;
`frontend/src/spikes/form/ConceptPicker.tsx` (slot props); `backend/core/api/sources.py` (operations and parameters); WP-020 `components/values/`.

## Tasks
1. `src/components/vocabulary-picker/` with `VocabularyPicker` (props: `id`, `value`, `onChange`, `bindings`, `disabled`; value type
   `ConceptValue = {uri, label, unverified?} | {text, lang?}`, exported from `types.ts` for WP-024).
2. **Source resolution** (`use-binding-sources.ts`): binding with `source` → that source; without → the visible source whose `scheme_uri`
   equals the binding's `scheme` (from the cached `list_sources` query). No match → the binding shows "source not available" and only manual URI/free text work.
3. **Search**: 300 ms debounce, min. 2 characters, `limit=20`, `scheme` and `roots` from the binding, `lang` = UI language; label, notation and
   the scheme title per hit; keyboard navigation (shadcn `command` + `popover`).
4. **Tree**: starts at the binding's `roots` (each loaded via `concept?uri=`) or the source roots if none; children loaded on expand (`children`);
   `select: "leaf"` makes nodes with `has_children` expandable but not selectable.
5. **Path**: the chosen value shows its ancestors (`ancestors`) as a breadcrumb; label as main text, URI in a tooltip with `CopyButton` and `ExternalLink` (ADR-0008 § Value display).
6. **Manual URI** (only when `allow_manual`): absolute `http(s)` URI check; then `concept?uri=` on the resolved sources — found → normal
   value with label, not found → `{uri, unverified: true}` shown with an "unverified" marker.
7. **Free text** (always, ADR-0021): text plus language (default UI language) → `{text, lang}`, shown with a "free text" marker.
8. Several bindings: one combined search over all resolved sources (results grouped by source); the tree has a source switch.
9. Replace the spike's `ConceptPicker` usage only in the spike prototype test if the props differ; the spike folder is otherwise untouched.

## Acceptance criteria
- With the KuR binding for the seed thesaurus: search "Korr" lists matching concepts within the bound branch only; picking one stores `{uri, label}`.
- `select: "leaf"`: a concept with children cannot be picked from search or tree.
- Manual URI of a seed concept → resolved label; unknown URI → `unverified: true`; `ftp://x` → rejected with a message.
- Source unavailable or 404 → picker still allows manual URI (if allowed) and free text; existing values still render.
- Network calls only through the generated client (`src/api/app/`).

## Tests required
Vitest with mocked client: debounce and min length, branch parameters passed, leaf rule in search and tree, lazy children load, manual URI
(valid, unverified, invalid scheme), free text, binding without `source` resolved by scheme, no matching source, keyboard selection, value display.

## Out of scope
Record form and saving (WP-024), binding override editing (WP-064), remote adapters (WP-060/061), structural concepts (WP-044), backend changes.

## Decisions (2026-11-10, Q37)
Depends on WP-020 (shared value components). Free text always offered; `allow_manual` toggles manual URIs only. Bindings without `source`
resolved by `scheme_uri` on the client. New dependency `cmdk` via shadcn `command` (its own filter off: `shouldFilter={false}`). No demo route.

## Human steps
None.
