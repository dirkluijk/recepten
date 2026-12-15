---
id: TASK-70
title: Long units are cut off in the ingredient rows
status: To Do
assignee: []
created_date: '2026-12-15T16:19:42Z'
labels:
  - editor
dependencies: []
ordinal: 70000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
TASK-54 sized the unit field for the longest unit in the seed list. A unit name or plural may be up to 20 characters (unitBody), so a unit of more than about 10 characters added in Beheer is still cut off in Recept bewerken.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A unit name or plural of 20 characters shows in full in the unit field, or the field shows it in a way that is readable without opening it, at 390px and on desktop, light and dark
- [ ] #2 The amount field still shows amounts like 1000 or 1½ in full
- [ ] #3 The browser test of TASK-54 also covers a 20 character unit
<!-- AC:END -->
