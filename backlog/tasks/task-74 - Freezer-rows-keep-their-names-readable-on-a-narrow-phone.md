---
id: TASK-74
title: Freezer rows keep their names readable on a narrow phone
status: Done
assignee: []
created_date: '2026-12-16T07:59:49Z'
labels:
  - ui
  - weekmenu
dependencies: []
ordinal: 74000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On a narrow Android phone (about 370 px), a Vriezer row with a planned chip, the amount stepper and Plan cut the name down to one letter, pushed "Bladerdeeg" against the stepper and broke "Vega gehakt" over two lines. Below 480 px a row with a chip or stepper now puts them and Plan on a second line under the name; rows without them stay on one line.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The name of a freezer row always shows whole on one line at 360 and 390 px
- [x] #2 Chip, stepper and Plan stay inside the screen
- [x] #3 e2e at 360 and 390 px in light and dark, failing without the fix
- [x] #4 Changelog line on 16 Dec
<!-- AC:END -->
