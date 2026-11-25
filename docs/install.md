# Installing conserFAIRy

Two ways to run the app on your machine: the **dev setup** (code changes show up immediately) and the **Docker stack** (built from
the checkout). Both use the same PostgreSQL container. The **production** server runs released images instead (§ Production).

## Requirements
- Linux or macOS with `make`, Docker (with Compose), [`uv`](https://docs.astral.sh/uv/) for Python and Node.js 22 with `npm`.
- An ORCID sandbox account (free, [sandbox.orcid.org](https://sandbox.orcid.org)): conserFAIRy signs people in with ORCID only.

## 1. Dev setup
```sh
git clone https://github.com/LasseMempel/conserFAIRy.git && cd conserFAIRy
cp .env.example .env                    # database, theme, recommended form (see the comments in the file)
cp backend/.env.example backend/.env    # Django settings for the dev servers, incl. ORCID (step 3)
make setup                              # starts PostgreSQL, installs backend + frontend dependencies, git hooks
make demo                               # loads the seeds and the example project (step 4)
make dev                                # backend on http://127.0.0.1:8000, app on http://127.0.0.1:5173
```

## 2. Docker stack
```sh
cp .env.example .env    # set POSTGRES_PASSWORD and the ORCID keys for anything beyond a local test
make setup              # among other things replaces the placeholder SECRET_KEY in .env by a generated one (WP-081)
make up                 # builds and starts db, backend and web; the app runs on http://localhost:8080
make demo STACK=1       # loads the seeds and the example project into the stack
make logs               # follow the logs; make down stops the stack
```
The backend image contains `fixtures/seeds/` and `fixtures/examples/`; the stack mounts the working copy's `fixtures/` over them. `make backup` writes a database dump to
`backups/`, `make restore FILE=backups/<file>.dump` loads one.

The backend refuses to start without `DEBUG` while `SECRET_KEY` is a placeholder; `make setup` writes a generated key into `.env`.
On every start it runs Django's deployment checks (`manage.py check --deploy`) and logs what they find.

**Under a path prefix** (as in production, `https://tools.leiza.de/conserfairy/`; WP-105):
```sh
URL_PREFIX=/conserfairy make up    # or URL_PREFIX=/conserfairy in .env; the web image is rebuilt with it
```
The app then answers at `http://localhost:8080/conserfairy/` (API, sign-in, `/conserfairy/admin/` included) and nothing answers
outside it. Set `FRONTEND_BASE_URL=http://localhost:8080/conserfairy` and register the ORCID redirect URI with the prefix (step 3).
The dev setup (`make dev`) stays at the root.

**Dev setup and stack share the database container.** `make up` restarts it without the port the dev tools use; run `make db` before
going back to `make dev` or `make test`.

## 3. ORCID sign-in (sandbox)
1. Sign in at [sandbox.orcid.org](https://sandbox.orcid.org) → *Developer tools* → register a public API client.
2. Redirect URI: `<FRONTEND_BASE_URL>/accounts/orcid/login/callback/`, i.e.
   `http://127.0.0.1:5173/accounts/orcid/login/callback/` (dev), `http://localhost:8080/accounts/orcid/login/callback/` (stack) or
   `http://localhost:8080/conserfairy/accounts/orcid/login/callback/` (stack under a prefix).
3. Put the client ID and secret into `ORCID_CLIENT_ID` / `ORCID_CLIENT_SECRET` (`backend/.env` for dev, `.env` for the stack) and keep
   `ORCID_BASE_DOMAIN=sandbox.orcid.org`.
4. If ORCID does not share an email address, sign-in still works: the email is optional (WP-004).

## 4. Seeds and the example (`make demo`)
`make demo` runs `manage.py seed_demo`, which loads, each only once, first CIDOC CRM and its extensions (`manage.py seed_cidoc`,
also on its own; the KuR data model builds on them), then the KuR seeds and the example:

| Project | Short name | Source |
|---|---|---|
| CIDOC CRM 7.1.3 (data model, fixed; CC BY 4.0) | `cidoc-crm` | `fixtures/seeds/cidoc/CIDOC_CRM_v7.1.3.rdf` |
| CRMinf 1.2.1 (fixed; CC BY 4.0) | `crminf` | `fixtures/seeds/cidoc/CRMinf_v1.2.1.rdf` |
| CRMsci 3.2 (fixed; CC BY 4.0) | `crmsci` | `fixtures/seeds/cidoc/CRMsci_v3.2.rdf` |
| CRMdig 5.0 (fixed; CC BY 4.0) | `crmdig` | `fixtures/seeds/cidoc/CRMdig_v5.0.rdf` |
| CRMarchaeo 2.1.1 (fixed; CC BY 4.0) | `crmarchaeo` | `fixtures/seeds/cidoc/CRMarchaeo_v2.1.1.rdf` |
| CRMtex 2.0 (fixed; CC BY 4.0) | `crmtex` | `fixtures/seeds/cidoc/CRMtex_v2.0.rdf` |
| CPM (fixed; the file states no licence or version) | `cpm` | `fixtures/seeds/cidoc/CPM.rdf` |
| LEIZA conservation thesaurus (vocabulary, fixed) | `conservation-thesaurus` | `fixtures/seeds/conservationthesaurus.ttl` |
| KuR data model (fixed) | `kur-data-model` | `fixtures/seeds/kur-ontologie.ttl` |
| KuR standard form, version 0.4 (fixed) | `kur-form` | `fixtures/seeds/kur-shapes.ttl` |
| Example: disc brooch and necklace from grave 112 (**invented data**), in the invented organisation `werkstatt` (no admin; add yourself with `create_organisation --segment werkstatt --admin <ORCID iD>`) | `kur-example` | `fixtures/examples/kur-example.json` |

All are public and have no owner; site admins manage them. Running `make demo` again changes nothing. To start from an empty
database: `make db-reset` (all local data is lost), then `make demo`.

## 5. Site admins
Site admins can see and manage every project (Q4); two or three per installation are recommended. A site admin is an ORCID account
promoted on the server: the person signs in once with ORCID, then (WP-107)
```sh
cd backend && uv run python manage.py make_site_admin 0000-0002-1825-0097             # dev
docker compose exec backend python manage.py make_site_admin 0000-0002-1825-0097      # stack
docker compose -f docker-compose.prod.yml exec backend python manage.py make_site_admin 0000-0002-1825-0097   # production
```
`--revoke` takes the rights back; the last site admin cannot be revoked. Running it again changes nothing.
As a fallback for the Django admin (`/admin/`, password login, no ORCID), `createsuperuser` still works:
```sh
cd backend && uv run python manage.py createsuperuser                      # dev
docker compose exec backend python manage.py createsuperuser               # stack
```
In the app everybody signs in with ORCID.

## 6. This installation's look (theme, logos, recommended form)
Set in the root `.env` and applied when the frontend is built (`make dev` reads it on start, the stack on `make up`):
- `VITE_THEME=nfdi4objects` (or `neutral`, the default for other installations).
- The NFDI4Objects and LEIZA logos are in the repository (`frontend/src/themes/nfdi4objects/brand/`, see `docs/design/README.md`).
- `VITE_RECOMMENDED_FORM` = the web address of the form new documentation projects should start with (here the KuR form,
  `https://www.w3id.org/conservation/terms/shapes`). Empty = no recommendation.
- Privacy notice (WP-108): `frontend/src/themes/<theme>/privacy.{de,en}.json` (sections of paragraphs, lists, links and
  `placeholder` blocks; no HTML), shown at `/privacy` and linked from the footer and the sign-in line. A theme without these files
  links to its `credits.privacy` page, if any (`neutral`: none). A new installation needs its own text, approved by its data
  protection officer; until `approvedOn` is set to the approval date (`YYYY-MM-DD`) the page says it is a draft. The
  `nfdi4objects` text is a draft: the LEIZA data protection officer fills in the placeholders and approves it before launch.

## Production (`https://tools.leiza.de/conserfairy/`)
Q3: the LEIZA Apache terminates TLS and proxies to the `web` container on `127.0.0.1:8080`; the images come from ghcr.io, built by
GitHub Actions on a version tag (`.github/workflows/release.yml`). The server needs no source code and no build tools.

**Server preparation** (Debian 13): Docker Engine and the Compose plugin from Docker's apt repository
([docs.docker.com/engine/install/debian](https://docs.docker.com/engine/install/debian/)), not Debian's `docker.io`. Firewall:
443 in; HTTPS out to `orcid.org` (sign-in), `ghcr.io` (images) and the vocabulary sources.

**Files** in one directory, e.g. `/opt/conserfairy/` (readable by root only, `chmod 600 .env`):
- `docker-compose.prod.yml` from the repository;
- `.env` from `.env.production.example`: fill `POSTGRES_PASSWORD`, `SECRET_KEY` (commands in the file) and the ORCID client.

**First start**
```sh
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml exec backend python manage.py seed_demo   # seeds + the invented example (Q3)
```
Migrations and Django's deployment checks run on every start; an error of the checks stops the backend (`... logs backend`).

**Apache** (inside the existing `<VirtualHost *:443>` of `tools.leiza.de`; modules `proxy`, `proxy_http`, `headers`):
```apache
# Lower-case address only; the old spelling redirects.
RedirectMatch 301 ^/conserFAIRy(/.*)?$ /conserfairy$1

ProxyPreserveHost On
RequestHeader set X-Forwarded-Proto "https"
<Location /conserfairy>
    ProxyPass        http://127.0.0.1:8080/conserfairy
    ProxyPassReverse http://127.0.0.1:8080/conserfairy
    LimitRequestBody 12582912
</Location>
# Django admin (password login) only from the internal VPN (Q3). Replace the range with the VPN's.
<Location /conserfairy/admin/>
    Require ip 10.0.0.0/8
</Location>
```
`ProxyPreserveHost` keeps `tools.leiza.de` as the host (it must be in `ALLOWED_HOSTS`); the 12 MB body limit equals nginx's and lies
above the app's upload limit (10 MB), so a larger file gets the app's translated message. Keep `mod_proxy`'s default
`X-Forwarded-For` (do not strip or overwrite it): the throttles count anonymous visitors by the address Apache adds there.
Everything else (CSP, cookies, HSTS) is set by the app.

**Server limits** (WP-080; `.env` keys, defaults in brackets):
- `NINJA_NUM_PROXIES` [0]: proxies in front of Django whose `X-Forwarded-For` entries are trusted; **2** here (Apache → nginx).
  With 0 every visitor counts as nginx's address.
- `UPLOAD_MAX_BYTES` [10485760 = 10 MB]: largest import file; Gunicorn's `--timeout` is 60 s (backend image) for files of this size.
  Raising it also needs nginx's `client_max_body_size` (12m, web image) and Apache's `LimitRequestBody`.
- `CACHE_URL` [`dbcache://django_cache`]: the cache shared by the Gunicorn workers (throttles, the cached report and export); the
  entrypoint creates the table on every start.
- Fixed in code: imports 30 per hour per user (dry runs and newer editions included); anonymous exports and SHACL reports
  30 per minute per address; the project-wide report and export are cached for 10 minutes per project state; list pages ≤ 500 items.

**ORCID** production client at [orcid.org/developer-tools](https://orcid.org/developer-tools) with the redirect URI
`https://tools.leiza.de/conserfairy/accounts/orcid/login/callback/` (exactly, incl. the trailing slash); its ID and secret go into
`.env`, with `ORCID_BASE_DOMAIN=orcid.org`.

**Resolver and w3id** (WP-038): every conserFAIRy URI (`BASE_URI` + `[organisation/]project/entry`, `…/project/`,
`…/project/version/<v>`) answers at `<FRONTEND_BASE_URL>/id/…` with a 303 to its page (browsers) or its RDF (Turtle, JSON-LD,
RDF/XML for data models; a `.ttl`, `.jsonld` or `.rdf` suffix picks the format). Set `BASE_URI=https://w3id.org/conserfairy/`
and, once the host is final, open a pull request at [github.com/perma-id/w3id.org](https://github.com/perma-id/w3id.org)
(ADR-0002: never automated) with `conserfairy/.htaccess`:
```apache
RewriteEngine on
RewriteRule ^(.*)$ https://tools.leiza.de/conserfairy/id/$1 [R=303,L]
```
One generic rule: the resolver negotiates and splits suffixes itself. Not needed in dev (`BASE_URI` points at the backend).

**First site admin:** sign in once with ORCID, then `docker compose -f docker-compose.prod.yml exec backend python manage.py
make_site_admin <ORCID iD>` (§ 5).

**Updates**
1. Backup (below).
2. Set `CONSERFAIRY_VERSION` in `.env` to the new release (tag without `v`).
3. `docker compose -f docker-compose.prod.yml pull && docker compose -f docker-compose.prod.yml up -d` (migrations run on start).
Going back = the previous version in `.env` and restoring the backup taken before (migrations are not reversed automatically).

**Backups** with `pg_dump`, never a copy of the running database volume; keep `.env` with them (without `SECRET_KEY` existing
sessions end, without the ORCID secret nobody can sign in):
```sh
docker compose -f docker-compose.prod.yml exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > conserfairy-$(date +%F).dump
docker compose -f docker-compose.prod.yml exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < conserfairy-<date>.dump
```

**Logs:** Docker keeps up to 3 × 10 MB per container (`docker-compose.prod.yml`); Docker rotates by size, not by age, so the
about-14-days rule of Q6 P5 depends on the traffic (see Q84). Apache's own log retention is agreed with the server admin.

## Troubleshooting
| Symptom | Fix |
|---|---|
| `make dev` or `make test`: database connection refused | `make db` (also after `make up`) |
| Port 5173, 8000 or 8080 in use | stop the other process, or the old dev servers (`pkill -f "vite"`, `pkill -f runserver`) |
| ORCID says the redirect URI is not registered | the URI in the ORCID client must match `FRONTEND_BASE_URL` exactly, incl. port and trailing slash |
| The example project is missing | `make demo` (dev) or `make demo STACK=1` (stack) |
