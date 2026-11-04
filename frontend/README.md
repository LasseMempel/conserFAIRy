# React + TypeScript + Vite + shadcn/ui

This is a template for a new Vite project with React, TypeScript, and shadcn/ui.

## Commands

Convenience scripts:

```bash
./scripts/setup.sh   # npm install
./scripts/test.sh    # typecheck + lint + build, then remove dist/
./scripts/dev.sh     # Vite dev server on 127.0.0.1:5173
```

## Authentication

Session-based ORCID login via django-allauth's headless API. The Vite dev server
proxies `/_allauth` and `/accounts` to the Django backend (see `vite.config.ts`).
The client lives in `src/lib/auth-client.ts`; the auth flow is:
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
