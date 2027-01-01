---
id: TASK-108
title: Weekmenu tabs touch the right edge at 360 px
status: Done
assignee:
  - '@jules'
created_date: '2026-12-31T23:32:50Z'
updated_date: '2027-01-01T12:42:23Z'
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
- [x] #1 At 360 px the Weekmenu tabs keep at least the page padding from the right edge, light and dark
- [x] #2 The e2e test for the tabs on a narrow phone checks that margin
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Below 380 px the gap between the Weekmenu tabs is 14 px instead of 22 px, so at 360 px 'Boodschappen' ends at the page padding, in line with Kopieer below it. The e2e test for the tabs on a narrow phone now checks that padding.
<!-- SECTION:NOTES:END -->
