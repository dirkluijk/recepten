---
id: TASK-27
title: Freezer list in the Weekmenu tab
status: Done
assignee: []
created_date: '2026-12-12T23:37:24Z'
updated_date: '2026-12-13T00:22:53Z'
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
Migration 0011 adds freezer_items (name, optional count of 1 or more with a free-text unit, for_whom). for_whom is free text, and no name is fixed in the code: the groups are the distinct for_whom values ('Voor <naam> 💛'), and adding, pasting or editing offers Vriezer, an existing person or 'Voor iemand anders…' with a name field. API under /api/menu/freezer (GET, POST with 1 to 100 items, PUT /:id, DELETE /:id) behind the /api/menu checks. /weekmenu/vriezer shows Vriezer and a group per person, each with quick add that parses 'boontjes 2 zakken' and '2x soep' and capitalises the name. Rows with a count get a stepper; minus at 1 hides the item and shows a 4 s toast with Ongedaan maken before the DELETE. The sheet edits name, count, unit and Voor wie. Offline reading and sign-out work as for Inspiratie. Note: switching tabs runs the normal route transition.

From Nora's review of the data-driven groups: (suggestion) Bewaar in the freezer sheet with 'Voor iemand anders…' and an empty name saves the item as Vriezer without a message, while the paste sheet disables its button; (nit) groups match the exact text, so 'Pip' and 'pip' become two groups.
<!-- SECTION:NOTES:END -->
