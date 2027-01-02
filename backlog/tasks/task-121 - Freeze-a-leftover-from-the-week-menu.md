---
id: TASK-121
title: Freeze a leftover from the week menu
status: In Progress
assignee:
  - '@dave'
created_date: '2027-01-02T18:09:59Z'
labels:
  - weekmenu
dependencies: []
ordinal: 118000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dirk, 2 Jan (via Vera): a planned recipe dish can go into the freezer as a leftover, with its number of portions. The freezer item keeps a link to its recipe (set null when the recipe is deleted, linked again by slug on import, as for ideas, TASK-86) and the menu day it came from. Jules builds the button on the planned dish.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 freezer_items gets an optional recipe (id with ON DELETE SET NULL, and the slug) and an optional source date; an import of a deleted recipe links it again; migration
- [ ] #2 An editor-only endpoint makes a freezer item from a recipe dish planned on a day: name is the recipe title, portions 1 to 20 are required, the unit is portie or porties, today is its date, and it links the recipe and the day
- [ ] #3 A day without that recipe, an unknown recipe or portions outside 1 to 20 are refused with a plain message
- [ ] #4 The freezer list gives each item its recipe (while it exists) and its source date; the existing freezer API and items without a recipe keep working
- [ ] #5 Tests and a changelog line
<!-- AC:END -->
