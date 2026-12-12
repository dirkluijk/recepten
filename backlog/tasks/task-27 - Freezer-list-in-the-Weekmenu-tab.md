---
id: TASK-27
title: Freezer list in the Weekmenu tab
status: In Progress
assignee: []
created_date: '2026-12-12T23:37:24Z'
updated_date: '2026-12-12T23:52:34Z'
labels:
  - weekmenu
dependencies: []
ordinal: 27000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A simple private freezer list: name, optional count, add, edit, remove, and a 'voor iemand' mark shown as its own group. No link to recipes or ingredients. Shape: mission home inspiratie-shape.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Editors can add, edit and remove freezer items with an optional count
- [x] #2 Items can be marked 'voor iemand' and are grouped separately
- [x] #3 Only signed-in editors can read or change the list
- [x] #4 Readable offline, cleared on sign-out
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0011 adds freezer_items (name, optional count of 1 or more with a free-text unit, for_whom). for_whom is free text so no name is fixed in the data; the app uses setAsideFor in src/menu/lists.ts for the Voor-group. API under /api/menu/freezer (GET, POST with 1 to 100 items, PUT /:id, DELETE /:id) behind the /api/menu checks. /weekmenu/vriezer shows the two groups, each with quick add that parses 'boontjes 2 zakken' and '2x soep' and capitalises the name. Rows with a count get a stepper; minus at 1 hides the item and shows a 4 s toast with Ongedaan maken before the DELETE. The sheet edits name, count, unit and the Voor-switch. Offline reading and sign-out work as for Inspiratie. Note: switching tabs runs the normal route transition.
<!-- SECTION:NOTES:END -->
