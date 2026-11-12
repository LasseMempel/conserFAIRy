# Installing conserFAIRy

Two ways to run the app on your machine: the **dev setup** (code changes show up immediately) and the **Docker stack** (what a server
runs). Both use the same PostgreSQL container. Production hosting with a public address is not covered yet (open question Q3).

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
The stack reads `fixtures/` through a read-only mount; nothing is copied into the images. `make backup` writes a database dump to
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
`make demo` runs `manage.py seed_demo`, which loads, each only once:

| Project | Short name | Source |
|---|---|---|
| LEIZA conservation thesaurus (vocabulary, fixed) | `conservation-thesaurus` | `fixtures/seeds/conservationthesaurus.ttl` |
| KuR data model (fixed) | `kur-data-model` | `fixtures/seeds/kur-ontologie.ttl` |
| KuR standard form, version 0.3 (fixed) | `kur-form` | `fixtures/seeds/kur-shapes.ttl` |
| Example: disc brooch and necklace from grave 112 (**invented data**) | `kur-example` | `fixtures/examples/kur-example.json` |

All four are public and have no owner; site admins manage them. Running `make demo` again changes nothing. To start from an empty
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
- Publisher logos are not in the repository. Put the web copies into `frontend/src/themes/nfdi4objects/brand/` (`nfdi4objects.png`,
  `nfdi4objects-white.png`, `leiza.png`, `leiza-white.png`; see `docs/design/README.md`). Without them the footer stays empty.
- `VITE_RECOMMENDED_FORM` = the web address of the form new documentation projects should start with (here the KuR form,
  `https://www.w3id.org/conservation/terms/shapes`). Empty = no recommendation.

## Troubleshooting
| Symptom | Fix |
|---|---|
| `make dev` or `make test`: database connection refused | `make db` (also after `make up`) |
| Port 5173, 8000 or 8080 in use | stop the other process, or the old dev servers (`pkill -f "vite"`, `pkill -f runserver`) |
| ORCID says the redirect URI is not registered | the URI in the ORCID client must match `FRONTEND_BASE_URL` exactly, incl. port and trailing slash |
| The example project is missing | `make demo` (dev) or `make demo STACK=1` (stack) |
