---
id: TASK-4
title: 'Slice 4: authentication'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:14Z'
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
- [ ] #1 Editors can register and sign in with a passkey
- [ ] #2 Google login works as a recovery route for allowlisted emails only
- [ ] #3 Sessions are stored in D1 and slide on use
- [ ] #4 Write routes live on protected paths separate from the public read paths and return 401 without a session
- [ ] #5 Secrets come from Wrangler secrets or .dev.vars and are never committed
- [ ] #6 Login and session renewal are verified inside the installed iOS PWA
<!-- AC:END -->
