---
id: TASK-17
title: Deploy main from CI
status: To Do
assignee: []
created_date: '2026-12-12T19:28:39Z'
labels:
  - deploy
dependencies:
  - TASK-10
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Split from TASK-10 AC 3: deploy main from GitHub Actions after the checks pass, with a scoped Cloudflare API token as a GitHub secret. Today deploys run by hand with a local wrangler login.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A GitHub Actions job deploys main after lint, typecheck, test, build and e2e pass
- [ ] #2 It uses a Cloudflare API token scoped to this Worker, D1, R2 and Workers AI, stored as a GitHub secret
- [ ] #3 Remote D1 migrations run before the deploy
- [ ] #4 No account id or token is committed
<!-- AC:END -->
