---
id: TASK-10
title: 'Slice 10: production deploy'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:16Z'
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
- [ ] #1 Production D1 and R2 resources exist and migrations are applied
- [ ] #2 The app is deployed as one Worker with Static Assets
- [ ] #3 CI deploys main with a scoped Cloudflare API token stored as a GitHub secret
- [ ] #4 No account IDs or secrets are committed beyond what Wrangler config requires
- [ ] #5 A custom domain is connected or a follow-up task exists for it
<!-- AC:END -->
