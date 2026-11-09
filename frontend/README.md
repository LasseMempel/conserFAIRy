# conserFAIRy frontend

React + TypeScript + Vite + shadcn/ui single-page app.

## Commands

Convenience scripts:

```bash
./scripts/setup.sh   # npm install
./scripts/test.sh    # typecheck, lint, fetch check, vitest, build; then remove dist/
./scripts/dev.sh     # Vite dev server on 127.0.0.1:5173
```

## API client

The app API is called only through the client generated from the Ninja OpenAPI spec (`@hey-api/openapi-ts`, config in
`openapi-ts.config.ts`). `make api` (repo root) exports the spec to `openapi/app.json` and regenerates `src/api/app/`; both are committed
and never edited by hand. CI runs `make api-check` and fails when they are stale. Use the generated TanStack Query options
(`src/api/app/@tanstack/react-query.gen.ts`) in hooks, e.g. `src/hooks/use-health.ts`. `src/lib/api-client.ts` configures both generated
clients (same-origin cookies, CSRF header on unsafe methods). No `fetch(` outside `src/api/` (checked by `scripts/test.sh`).

## i18n

All UI strings live in `src/i18n/en.json` and `src/i18n/de.json` (same keys, checked by a test; key types come from `en.json`, so a
missing key fails the typecheck). Use `const { t } = useTranslation()`. ESLint rejects literal text and literal `alt`/`title`/
`placeholder`/`aria-label` values in `src/components/*.tsx`, `src/pages/`, `src/layouts/` (not in `src/components/ui/`).
`dangerouslySetInnerHTML` is rejected everywhere (ADR-0018).

## Tests

- vitest + React Testing Library; the test file sits next to the code: `foo.tsx` → `foo.test.tsx`, `use-x.ts` → `use-x.test.tsx`.
- Render components with `renderWithProviders` from `src/test/render.tsx` (query client, router, theme); setup in `src/test/setup.ts`
  (jest-dom matchers, `matchMedia` stub, language reset to `en` after each test).
- Mock the generated SDK module (`vi.mock("@/api/app/sdk.gen")`), not `fetch`.
- Query by role or visible text, not by class names.

## Authentication

Session-based ORCID login via django-allauth's headless API. The Vite dev server
proxies `/_allauth` and `/accounts` to the Django backend (see `vite.config.ts`).
The client is generated from allauth's own spec (`openapi/allauth.json` → `src/api/allauth/`, `make api`); `src/lib/auth-client.ts`
is a thin wrapper (session mapping, ORCID redirect form). The flow is:
`nav-user.tsx` → `redirectToProvider('orcid', AUTH_CALLBACK_URL)` → ORCID →
`/auth/callback` (`AuthCallbackPage`).

## Adding components

To add components to your app, run the following command:

```bash
npx shadcn@latest add button
```

This will place the ui components in the `src/components` directory.

## Using components

To use the components in your app, import them as follows:

```tsx
import { Button } from "@/components/ui/button"
```
