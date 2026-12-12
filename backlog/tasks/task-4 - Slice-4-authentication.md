---
id: TASK-4
title: 'Slice 4: authentication'
status: Done
assignee: []
created_date: '2026-12-12T15:57:14Z'
updated_date: '2026-12-12T18:28:40Z'
labels:
  - mvp
dependencies:
  - TASK-1
ordinal: 4000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Better Auth with passkeys, a sliding database-backed session cookie, Google login as recovery and an allowlist of two editors.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Editors can register and sign in with a passkey
- [x] #2 Sessions are stored in D1 and slide on use
- [x] #3 Write routes live on protected paths separate from the public read paths and return 401 without a session
- [x] #4 Secrets come from Wrangler secrets or .dev.vars and are never committed
- [x] #5 Login and session renewal are verified inside the installed iOS PWA
- [x] #6 Recovery: a signed-in editor can add a second passkey; there is no Google login (decision Dirk, 2026-12-12)
- [x] #7 Editors join without e-mail through one-time invite codes created with a script, bound to an allowlist of two editors kept as a secret
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Better Auth 1.7.30 with @better-auth/passkey on the D1 binding (Kysely D1 dialect), one auth instance per request so rpID and origin follow the host (localhost, workers.dev, custom domain). Email/password off, sessions 365 days with updateAge 1 day. A databaseHooks.user.create guard and the invite endpoint both check EDITOR_EMAILS. Invites: custom plugin endpoint POST /api/auth/invite/redeem marks a hashed code used in one UPDATE ... RETURNING, creates the user if needed and sets the session cookie; the client then registers a passkey. Codes come from npm run invite (scripts/invite.ts). Write routes: /api/edit/* behind a session and allowlist check (401 otherwise); there are none yet. Pages: /welkom?code=, /inloggen, /account (list, add and remove passkeys, the last one cannot be removed; log out). No link to them in the UI yet; slice 5 puts login behind the edit button as the spec describes. The service worker caches only the public reads now, never /api/auth or /api/edit. Tests: worker tests for invites, allowlist, sliding session and 401; Playwright with a Chromium virtual authenticator for invite, backup passkey after losing the first device, log out and passkey login, and for a session that survives reload and a new page with the service worker active. AC 5 (installed iOS PWA) is Dirk's device test. Local and CI e2e use .dev.vars.example; wrangler types reads it too, so Env knows the secret names without values.

Review fixes (Nora, slice 4): freshAge stays one day; an older session confirms with an existing passkey before adding one (account page), and an invite stays usable until its editor has a passkey, so a failed first registration can be retried later. authSecret() refuses a missing or short BETTER_AUTH_SECRET (500). A before hook refuses deleting the last passkey (LAST_PASSKEY). /api/edit/* refuses non-GET requests from another Origin (403). Better Auth rate limiting is on, with customStorage on the Workers rate limiting binding AUTH_RATE_LIMIT (30 per minute per IP and path, no D1 writes); Better Auth's per-rule window is ignored because the binding's limit is fixed. e2e covers the next-day invite retry and the re-confirmation with a second (usb) virtual authenticator.

Second review round: passkeys are deleted through /api/auth/editor/delete-passkey (passkey-guard plugin) with one conditional DELETE, so simultaneous deletes keep one passkey; the plugin's own delete endpoint is blocked. npm run invite -- <email> --reset-passkeys recovers an editor who lost every device: removes their passkeys and sessions and voids older invites in the same batch as the new invite (e2e covered, README section).

AC 5 verified by Dirk on 2026-12-12: login from the home screen app works and survives closing the app completely.
<!-- SECTION:NOTES:END -->
