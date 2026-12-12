---
id: TASK-10
title: 'Slice 10: production deploy'
status: Done
assignee: []
created_date: '2026-12-12T15:57:16Z'
updated_date: '2026-12-12T21:12:50Z'
labels:
  - mvp
dependencies:
  - TASK-4
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First production deploy on Cloudflare, custom domain later (recepten.dirkluijk.nl or .dev).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Production D1 and R2 resources exist and migrations are applied
- [x] #2 The app is deployed as one Worker with Static Assets
- [ ] #3 CI deploys main with a scoped Cloudflare API token stored as a GitHub secret
- [x] #4 No account IDs or secrets are committed beyond what Wrangler config requires
- [x] #5 A custom domain is connected or a follow-up task exists for it
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
From the slice 4 review: passkeys are bound to the host they were made on (rpID per host). After moving to the custom domain both editors need a new invite and a new passkey. Then also pin the allowed hosts and consider turning off workers_dev and preview URLs, so production D1 has one login host.

Custom domain (2026-12-12): dirkluijk.nl is an active zone on Dirk's account. wrangler.jsonc gets routes [{ pattern: recepten.dirkluijk.nl, custom_domain: true }], vars.APP_HOST, preview_urls false and run_worker_first true. workers.dev stays on only to redirect: worker/host.ts answers every request there with a 301 (308 for writes) to the same path and query on APP_HOST, except /sw.js, which is a farewell service worker that clears the old caches, unregisters and navigates open windows to the new domain, because an app installed on workers.dev would otherwise keep serving its cached shell. Auth is pinned: authOrigin() allows APP_HOST (as https://APP_HOST, also baseURL and trustedOrigins) and localhost/127.0.0.1 for dev and tests; /api/auth and /api/edit answer 404 on any other host. Link previews, og:image and the PDF render use the request origin, so they follow the new host; the manifest and service worker use relative paths. AC 3 (CI deploy) moved to TASK-17.

Review (Nora): approved for deploy. Her two suggestions are in: plain http on APP_HOST now gets a 301 (308 for writes) to https, and run_worker_first is ['/*', '!/assets/*', '!/icons/*'] so hashed assets and icons do not count against the Workers Free daily limit.

Done (2026-12-12): Dirk and Mira both logged in on https://recepten.dirkluijk.nl with new passkeys (both accounts in remote D1). AC 3 (CI deploy) is open in TASK-17.
<!-- SECTION:NOTES:END -->
