---
id: TASK-73
title: Long not eaten row in Inspiratie
status: To Do
assignee: []
created_date: '2026-12-15T16:27:51Z'
updated_date: '2026-12-15T16:27:51Z'
labels:
  - weekmenu
dependencies: []
ordinal: 73000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A row in Inspiratie with recipes that have not been eaten for a long time, based on the week menu history.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Inspiratie shows a 'Lang niet gegeten' row with recipes whose last time on the week menu is long ago, oldest first
- [ ] #2 Recipes that were never on the week menu are handled in a clear way (left out or shown separately)
- [ ] #3 Tapping a recipe opens it, with the option to put it on the week menu
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Start after a few weeks of week menu data, around mid January 2027; before that the row says little.
<!-- SECTION:NOTES:END -->
