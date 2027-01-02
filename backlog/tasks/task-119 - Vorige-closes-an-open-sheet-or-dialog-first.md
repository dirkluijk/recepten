---
id: TASK-119
title: Vorige closes an open sheet or dialog first
status: Done
assignee:
  - '@jules'
created_date: '2027-01-02T16:20:00Z'
updated_date: '2027-01-02T17:06:12Z'
labels:
  - ui
dependencies: []
ordinal: 116500
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dirk (2 Jan): Android's and the browser's Vorige left the page while a bottom sheet or dialog was open. It should close the top sheet or dialog instead, one at a time when they are nested, without leaving a step behind.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Vorige with a sheet or dialog open closes it and stays on the page
- [x] #2 Nested layers (line sheet > chooser, Picnic proposal > dialog, day sheet > Blader) close one at a time
- [x] #3 Closing with the cross, a swipe, Escape or an action takes the history entry back without navigating
- [x] #4 The in-app back helper of TASK-91 skips these entries, and a reload leaves no extra step
- [x] #5 One shared hook for all sheets and dialogs
- [x] #6 Unit tests and an e2e test with page.goBack() for an open sheet, nested sheets and after closing with the cross
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Live in ea0ace0 (CI green). useBackClose in src/lib/backClose.ts, used by all 17 sheets and dialogs. Each open layer owns one history entry on top of the page's, marked with its depth in history.state.sheet and carrying the router's key and index, so the router sees no navigation. installBackClose runs in main.tsx before the router: its popstate listener (capture) closes the layers above the depth Vorige lands on, and keeps its own steps from the router. A layer closed another way is taken back with history.go; router pushes and replaces in the meantime wait until that is done. An entry left behind (a sheet closed by leaving the page, or a reload) is stepped past in the direction of the step, so it is never an extra step, also not for useBack. The line sheet and the chooser replace each other rather than nest: Vorige in the chooser brings the line sheet back. Tests: src/lib/backClose.test.tsx (open, nested, cross, entry left behind) and the e2e 'Vorige closes an open sheet, nested ones one at a time, and leaves no extra step' (day sheet > Blader, after Annuleer, after a reload).
<!-- SECTION:NOTES:END -->
