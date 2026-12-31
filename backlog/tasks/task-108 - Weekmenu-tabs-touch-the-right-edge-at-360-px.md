---
id: TASK-108
title: Weekmenu tabs touch the right edge at 360 px
status: To Do
assignee:
  - '@jules'
created_date: '2026-12-31T23:32:50Z'
labels:
  - weekmenu
  - ui
dependencies: []
ordinal: 108000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Vera's check on the TASK-105 screenshots (1 Jan): at 360 px the last tab 'Boodschappen' under Weekmenu runs up to the right edge of the screen. It already did so before TASK-105 (the tabs fit, as the TASK-72 e2e test checks, but with no room to spare). Give the four tabs a little air on narrow phones, for example a smaller gap or font size below 380 px, or let the row scroll sideways.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 At 360 px the Weekmenu tabs keep at least the page padding from the right edge, light and dark
- [ ] #2 The e2e test for the tabs on a narrow phone checks that margin
<!-- AC:END -->
