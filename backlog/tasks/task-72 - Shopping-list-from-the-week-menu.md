---
id: TASK-72
title: Shopping list from the week menu
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-15T16:27:50Z'
updated_date: '2026-12-31T15:40:21Z'
labels:
  - weekmenu
dependencies: []
ordinal: 72000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A shopping list built from the ingredients of the recipes planned on the week menu: summed per unit, grouped, and tickable while shopping. Freezer dishes are left out. A Picnic integration is wanted later and research is running (picnic-api.md in the mission home), so the list model must be easy to export.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 For a chosen week (default next week) the list holds the ingredients of every planned recipe dish, with the recipes each line came from; freezer dishes and dishes without a recipe are left out
- [ ] #2 The same ingredient (normalized name) with the same unit is summed (2 x 200 g becomes 400 g); different units stay separate lines, no conversion between units
- [ ] #3 A row linked to another recipe (TASK-90) is a normal line; it is left out when that recipe is planned in the same week itself, whose ingredients then count instead; a linked recipe is never added automatically
- [ ] #4 A pantry flag per ingredient name (household setting, no stock or amounts): flagged lines are not on the list but in an 'Even checken' row, from which an editor can put one on this week's list; editors switch the flag on and off from the list; starts with salt, pepper, oil, sugar, flour, stock cubes, rice, couscous and dried herbs and spices
- [ ] #5 Fixed groceries: a separate list in Mijn (name, optional count), always at the top of each week's list; starts with eieren, haverdrink and kwark
- [ ] #6 Per line, remove it for this week and tick it off while shopping; both are stored per week in D1 and shared between editors
- [ ] #7 'Kopieer lijst' copies the list as plain text
- [ ] #8 The list is plain data (name, amount, unit, source recipes, state) behind editor-only endpoints, so a Picnic adapter can build on it later; no Picnic code
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Decision (22 Dec): a Picnic integration is off for now, because Picnic's internal app API changes too often. AC #5 stays as a plain, export-friendly list model, but is no longer a Picnic requirement.

31 Dec (Vera, Dirk approved): scope widened with the Picnic design (picnic-bestellingen.md 'Suggested design boundary', ideas-later.md 2026-12-31) without any Picnic integration. The ACs above replace the earlier ones: ticks are shared per week in D1 instead of per device, and grouping by kind of product is not part of this slice (a stable alphabetical order instead).
<!-- SECTION:NOTES:END -->
