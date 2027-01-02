---
id: TASK-121
title: Freeze a leftover from the week menu
status: Done
assignee:
  - '@dave'
created_date: '2027-01-02T18:09:59Z'
updated_date: '2027-01-02T19:08:06Z'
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
- [x] #1 freezer_items gets an optional recipe (id with ON DELETE SET NULL, and the slug) and an optional source date; an import of a deleted recipe links it again; migration
- [x] #2 An editor-only endpoint makes a freezer item from a recipe dish planned on a day: name is the recipe title, portions 1 to 20 are required, the unit is portie or porties, today is its date, and it links the recipe and the day
- [x] #3 A day without that recipe, an unknown recipe or portions outside 1 to 20 are refused with a plain message
- [x] #4 The freezer list gives each item its recipe (while it exists) and its source date; the existing freezer API and items without a recipe keep working
- [ ] #5 Tests and a changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave · MVP): migration 0044 adds freezer_items.recipe_id (ON DELETE SET NULL), recipe_slug and source_date; the import relinks recipe_id by slug like ideas (historyStatements). POST /api/menu/freezer/leftover { date, recipe, count 1..20 } (editor-only under /api/menu, origin check) checks that the recipe is planned on that date, then inserts name = recipe title, count, unit 'portie'/'porties', created_by, recipe and date; created_at is today as for any item. Every tap makes a new item (a leftover of another day is another box). FreezerItem gets recipe { slug, title } | null (while the recipe exists) and fromDate; existing items have both null; PUT and the old POST are unchanged. The freezer page's toBody now leaves recipe and fromDate out of a PUT (the body is strict), with a fixture that is a leftover. Changelog line: with Jules' button, as nothing shows before it (AC 5 then).

Review (Nora · picnic): ready on 6d890ca. Live 2 Jan 20:07 (19:07 UTC) as 6d890ca (run 53343359951), migration 0044_freezer_leftovers applied. Jules builds the button and adds the changelog line (AC 5) with it.
<!-- SECTION:NOTES:END -->
