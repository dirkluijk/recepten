---
id: TASK-10
title: 'Slice 10: production deploy'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:16Z'
updated_date: '2026-12-12T16:54:51Z'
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
From the slice 4 review: passkeys are bound to the host they were made on (rpID per host). After moving to the custom domain both editors need a new invite and a new passkey. Then also pin the allowed hosts and consider turning off workers_dev and preview URLs, so production D1 has one login host.
<!-- SECTION:NOTES:END -->
