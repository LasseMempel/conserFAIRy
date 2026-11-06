# ADR-0018: User input — validate on input, encode on output

Status: accepted (2026-11-06)

## Decision
All user-supplied content (form fields, comments, labels, uploaded files, query parameters) is untrusted. We store text **as plain text, unchanged
in meaning**, and make it safe **at the output** for each target format. We do not "clean" stored text with ad-hoc filters.

**Input (backend, Pydantic/Ninja schemas)**
- Every string field has a max length; strings are NFC-normalized and control characters except `\n`, `\t` are rejected.
- URIs: absolute, scheme `http`/`https` only (also `urn:` where a field allows it); `javascript:`, `data:` and relative URIs are rejected.
- Language tags are validated (BCP 47 subset `^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$`). Slugs and notations follow ADR-0002.

**Output**
- HTML: React escaping only. `dangerouslySetInnerHTML` is forbidden (ESLint `react/no-danger` as error). Comments are plain text in the MVP.
  If markdown is added later: `react-markdown` without raw HTML (no `rehype-raw`), links limited to `http(s)`/`mailto`, `rel="noopener noreferrer"`.
- SQL: Django ORM only; the single raw-SQL place (`GraphService`, ADR-0015) uses query parameters.
- RDF: build graphs with rdflib terms (`URIRef`, `Literal`) and serialize; never concatenate Turtle, JSON-LD or SPARQL strings.
  SPARQL adapters bind values through `initBindings` or a vetted escape function (WP-061).
- CSV export: cells starting with `=`, `+`, `-`, `@`, tab or CR are prefixed with `'` (formula injection).
- JSON responses are produced by Ninja schemas, never by string formatting.

**Uploads and parsers** (security-sensitive, always `review` tier)
- Size limit per upload (setting, default 50 MB); RDF parsed with rdflib from bytes in memory, format from the extension/whitelist.
- No network access while parsing: `owl:imports` and remote contexts are never fetched; JSON-LD remote context loading is disabled;
  RDF/XML is parsed without external entity resolution.
- Import reports echo user content only through the normal output encoding.

## Consequences
- WP-003 adds the ESLint rule; WP-011 adds the string/URI field types in `core/schemas/fields.py`; parser WPs are `review` tier.
- `docs/review-checklist.md` checks these rules for every package.
