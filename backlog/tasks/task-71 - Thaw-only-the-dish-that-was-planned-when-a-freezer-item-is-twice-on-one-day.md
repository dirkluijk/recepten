---
id: TASK-71
title: Thaw only the dish that was planned when a freezer item is twice on one day
status: To Do
assignee: []
created_date: '2026-12-15T16:19:42Z'
labels:
  - weekmenu
dependencies: []
ordinal: 71000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Nit from the review of TASK-51: the thaw transition is matched on the freezer item id only, so when the same freezer item is planned twice on one day, both dishes thaw.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 When the same freezer item is twice on one day, only the dish that was just planned shows the thaw transition and the line with what is left
- [ ] #2 A test covers a day with the same freezer item twice
<!-- AC:END -->
