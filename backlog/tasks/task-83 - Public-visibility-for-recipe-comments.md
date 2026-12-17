---
id: TASK-83
title: Public visibility for recipe comments
status: To Do
assignee: []
created_date: '2026-12-17T08:22:49Z'
labels:
  - app
dependencies: []
ordinal: 83000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Follow-up of TASK-81. An editor can make a comment public per comment; the default stays private. Anonymous visitors of a recipe see only public comments, with the author's first name. Editors keep seeing all comments. Needs Nora's review (public API, privacy).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each comment has a public/private toggle for its author; new comments are private by default
- [ ] #2 The anonymous recipe API returns only public comments of that recipe, with date, reaction, text and the author's first name; never e-mail addresses, user ids or private comments
- [ ] #3 Editors see all comments of a recipe, with a clear marker for the public ones
- [ ] #4 Making a comment private again removes it from the public response at once; public caches and the offline copy never keep a private comment
- [ ] #5 Endpoint tests cover the anonymous view, an editor's view, the author-only toggle (403 for another's) and the origin check
<!-- AC:END -->
