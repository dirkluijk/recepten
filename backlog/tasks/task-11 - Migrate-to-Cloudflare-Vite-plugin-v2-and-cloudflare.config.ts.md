---
id: TASK-11
title: Migrate to Cloudflare Vite plugin v2 and cloudflare.config.ts
status: To Do
assignee: []
created_date: '2026-12-12T16:05:54Z'
labels:
  - tooling
dependencies: []
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
@cloudflare/vite-plugin is pinned to ^1.72.2 because v2 no longer reads wrangler.jsonc and needs cloudflare.config.ts (npx cf migrate). The workerd bundled with the v1 line accepts compatibility dates only up to 2026-12-08, so compatibility_date in wrangler.jsonc must not be raised before this migration.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Project config moves to cloudflare.config.ts via npx cf migrate --bundler vite, and wrangler.jsonc is removed or no longer needed
- [ ] #2 @cloudflare/vite-plugin is on v2 and @cloudflare/vitest-plugin reads the new config
- [ ] #3 compatibility_date is raised to a current date
- [ ] #4 dev, preview, test, e2e, D1 migrations and the deploy command work as before; README is updated
<!-- AC:END -->
