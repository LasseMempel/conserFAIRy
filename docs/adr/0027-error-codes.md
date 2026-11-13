# ADR-0027: Error codes: services send a code and parameters, the UI writes the sentence

Status: accepted (2026-11-13; WP-078 D1–D3, human). Applies ADR-0023 (plain language) and ADR-0018 (output encoding) to errors.

## Context
Service errors reach the user as the English text the backend wrote (`{detail, errors, field}`), often with IRIs and RDF terms
(`Import rejected. https://example.org/hausliste/c prefLabel: more than one value in language 'de'`, audit 2026-11 § W-3). The German UI
then shows English, technical text on tier-1 screens. Request validation by django-ninja has a second shape (`detail: [{type, loc, msg, ctx}]`).
Translating server text in the browser by pattern matching would break with every wording change; translating in the backend would need
the UI language there and a second set of strings next to `de.json`/`en.json`.

## Decision
1. **A code per message class.** Every error the UI should explain carries `code`, a dotted lower-case id
   (`import.file_type`, `skos.pref_label_twice`): first part = area (`import`, `resource`, `scheme`, `text`, `validation`, …), rest = the
   case in snake case. One code per message class, not per call site; codes are stable once released (rename = new code).
2. **Parameters are data.** `params` hold JSON-safe values only (strings, numbers, booleans, lists of them, language maps). Names of things
   the user knows (labels, file names) are params, never part of the code. Conventions: `label` = the name of the thing the sentence is
   about (a language map or a string); `lang` = a language tag (the UI adds its name); `subject` = name of the thing a listed item belongs
   to (the UI writes "„subject“: sentence").
3. **Body shape only grows.** `ServiceError(message, errors, field, extra, code=…, params=…)`; the body keeps `detail` (English sentence),
   `errors` (English texts) and `field`, and adds `code`, `params` and `items: [{code, params, text}]` for listed errors (`code` may be
   null). `extra` keys never use these names. Unconverted services keep working unchanged.
4. **Schema validators** raise `CodedValueError(code, message, params)` (a pydantic custom error): pydantic reports it with `type` = code
   and `ctx` = params, so the same code reaches the UI through `ResourceService.validate` items and through ninja's request validation.
   Common pydantic types (`missing`, `string_too_long`, `string_pattern_mismatch`, `extra_forbidden`) map to `validation.*` codes.
5. **English `detail` stays** for API clients, logs and the "Technical details" panel (D3). The UI resolves `code` → `errors.<code>` in
   `de.json`/`en.json` with the params; an unknown code shows the generic sentence; an error or item without a code shows its text as
   before (stored import reports keep their old strings). The raw text of a translated error is shown only inside "Technical details".
6. **Params are text.** They are interpolated by i18next and rendered by React as text, never as HTML (ADR-0018).
7. **Checked by a test**: every code raised in `backend/core/` has a key in both language files (`core/tests_error_codes.py`).

## Options considered
- *Translate in the backend* (Accept-Language): rejected; a second set of UI strings, and the API answer would depend on the caller.
- *Match English texts in the UI*: rejected; brittle, every wording change breaks a translation silently.
- *Replace `detail` by the code*: rejected; API clients and logs lose the readable message, and the 25 forms reading it today would break at once.

## Consequences
- WP-078 converts the import path and resource validation; WP-113 the other services (projects, members, releases, profiles, records,
  sources). Until then their messages appear as before.
- New service errors and validators get a code and de + en texts in the same change; reviews check it.
