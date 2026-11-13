# WP-080: Server limits

Status: done

Tier: strong+review   ·   Depends on: WP-025, WP-078   ·   Size: M (one commit series)

## Goal
No single user or anonymous visitor can tie up the server: uploads are only as large as a request can process, imports are
throttled per user, list pages have a maximum size, and the project-wide SHACL report and exports are cached per revision and
throttled for anonymous visitors.

## Read first
`docs/audit/2026-11/02-security.md` § S-2, § S-3, § Low (row S-7); `docs/open-questions.md` Q58;
`backend/djangoproject/settings.py` (`UPLOAD_MAX_BYTES`, ninja settings); `backend/Dockerfile` (Gunicorn `CMD`);
`backend/core/api/imports.py`; `backend/core/api/exports.py` (`_report`, `records_shacl`, `export_records`);
`backend/core/services/record_export.py` (`RecordExportService`); `frontend/nginx.conf.template` (`client_max_body_size`, `X-Forwarded-For`).

## Seams
- Throttles count by client: behind the LEIZA Apache and our nginx every request comes from nginx; without `NINJA_NUM_PROXIES` the
  whole `X-Forwarded-For` header is the key (spoofable, D5) → test with a forged header.
- Throttles and the report cache need a cache shared by the 3 Gunicorn workers; the default local-memory cache is per worker (D4)
  → entrypoint creates the cache table; test uses the configured backend.
- Cache key must change with every write that changes the report: record writes, re-pin (`Project.revision`), and a new profile
  release does not matter (the pin names a release) → key = slug + `Project.revision` + pinned release id + format; test: write a
  record, the report changes.
- Visibility: a cached report of a project that becomes private must not be served → the cache sits behind the existing
  permission check, never in front of it (test: private → 404 although cached).
- Edition imports (`POST …/import/edition`, WP-098) are imports too → same throttle.
- nginx `client_max_body_size` must stay ≥ `UPLOAD_MAX_BYTES` or users get nginx's HTML 413 instead of our message.
- Frontend: the import dialog's file-size hint (if any) reads the limit → check `ImportFlow` for a hardcoded 50 MB.

## Tasks
1. `UPLOAD_MAX_BYTES` default 10 MB (D1); nginx `client_max_body_size` 12m; Gunicorn `--timeout` 60 in `Dockerfile` `CMD`.
   A larger file → 413 with code `import.too_large` and the limit in MB as parameter (translated through WP-078, D1). The import
   dialog checks the file size before uploading and shows the same sentence (limit from `ImportOut`/OpenAPI description or a
   constant compared with the server value in a test).
2. `NINJA_PAGINATION_MAX_LIMIT = 500` (S-7).
3. Django cache: `DatabaseCache` (`CACHES` from env, default table `django_cache`); `createcachetable` in `docker-entrypoint.sh` and
   in the test setup (D4). `NINJA_NUM_PROXIES` from env (default 0; production 2, `.env.production.example`) (D5).
4. Throttles (django-ninja `throttle=`): imports incl. dry runs and editions 30/hour per user (D2); anonymous project-wide SHACL
   report and exports 30/minute per client (D3); 429 body in the service-error shape.
5. Project-wide SHACL report and record export: cached per key of § Seams for 10 minutes, after the permission check (D3).
6. `docs/install.md § Production`: the new env keys; `docs/STATUS.md`.

## Acceptance criteria
- An 11 MB upload → 413 with our translated message naming the limit, never nginx's HTML page (test); a 9 MB file passes the
  size check; the dialog refuses an 11 MB file before uploading (frontend test).
- The 31st import of a user within an hour → 429; another user is not affected (test with a frozen clock or a low test rate).
- `?limit=100000` → 422, `maximum: 500` in OpenAPI (test; criterion amended per Q86, human 2026-11-13).
- Anonymous: second `GET /shacl` with no write in between does not run pyshacl (test counts calls); after a record write it does.
- A forged `X-Forwarded-For` does not give an anonymous client a fresh throttle bucket when `NINJA_NUM_PROXIES` is set (test).
- Private project: cached report not served to a stranger (404, test).

## Tests required
Throttle allowed/denied per endpoint group, cache hit/miss/invalidation, limit cap, size limit; permission tests for the cached
endpoints (anonymous allowed on public, denied on private).

## Out of scope
Background import jobs with progress (Q58 "later"); per-record report caching; rate limits for other writes.

## Review focus
Throttle identity behind two proxies; cache never in front of the permission check; cache key covers every input of the report.

## Decisions
Decided (human, 2026-11-13), as recommended, with these answers:
- D1 Upload limit **10 MB** with Gunicorn timeout 60 s (largest seed file 0.8 MB; 10 MB parse ≈ 6 s, twice with the dry run). The user gets a translated message with the limit, also before uploading (task 1).
- D2 Import throttle **30 per hour per user**, dry runs and editions included (one import attempt = 2 requests).
- D3 Project-wide SHACL report and exports stay **open to anonymous visitors** of public projects (open data), cached 10 min per
  revision and throttled 30/min per client — instead of the audit's "login required" (human: "it's open data").
- D4 Cache backend: **database cache** (shared by workers, no new service, no new dependency). Redis only when background jobs
  arrive (Q58 "later") or the database cache becomes a measured bottleneck.
- D5 `NINJA_NUM_PROXIES` = **2** in production (Apache → nginx), 0 in dev. nginx stays: it already serves the SPA, static files and
  the CSP from config versioned in this repo (WP-105/106); without it that config would move onto the LEIZA Apache, outside the repo.
  Apache's `mod_proxy` sets `X-Forwarded-For` by default.

## Human steps
When setting up the Apache vhost: keep `mod_proxy`'s default `X-Forwarded-For` (do not strip it) (D5).

## Review
2026-11-13 · Claude Opus 5.5 (fresh session), batch B′ review per `docs/review-checklist.md` on `reviewed..HEAD`; `make tested` confirms the batch-end run.
- Scope and criteria: covered in `core/tests_limits.py` and `import-flow.test.tsx`; page cap answers 422 instead of clamping (Q86,
  left to the human; recommendation there).
- Review focus: throttle identity — ninja runs auth before throttles (imports: 401 before any bucket), `get_ident` with
  `NUM_PROXIES=2` takes `addrs[-2]` = the address Apache appended (nginx appends Apache), forged entries further left are ignored
  (test). The cache sits behind `_service` (`ProjectService.get`, 404 for private) in both cached endpoints (test). Cache key:
  revision (record writes, re-pin), pinned release (immutable), `updated_at` and project URI (header); `RecordExportService.all()`
  does not depend on the viewer, the shapes' header (profile project metadata) does not change validation results.
- Seams looked at: `RecordExportService` readers (`api/exports.py`), `ShaclProfileWriter`/`ProfileSource.of_release`,
  `RecordRdfWriter` (no creator names), `ImportFlow` size hint (`lib/limits.ts`, kept equal by test).
- Finding F1 (fixed): `AnonymousThrottle` stored the plain client IP in the cache key. Django's database cache deletes expired rows
  only when it holds more than `MAX_ENTRIES` (300) rows, so on a quiet instance anonymous visitors' addresses would stay in
  `django_cache` indefinitely, which the privacy notice (WP-108) did not mention. Fix: the key holds `salted_hmac(scope, ip)`
  (`api/throttles.py`); test `test_the_throttle_never_stores_a_client_address` fails on the old code; privacy text (de + en) says
  the server keeps a value made from the address, never the address.
- Note: `ontology/property-table.tsx` now fetches 500 per kind without a "more" hint; an ontology with more than 500 object or
  datatype properties would be cut silently (added to Q86).
- Human steps (production, outside the repo): `.env` `NINJA_NUM_PROXIES=2`; Apache vhost `LimitRequestBody 12582912` and keep
  `mod_proxy`'s `X-Forwarded-For`. Both are in `docs/install.md § Production` and `.env.production.example`; checked consistent with
  nginx `client_max_body_size 12m` and `UPLOAD_MAX_BYTES` 10 MB.
- Verdict: **pass** (after F1).
