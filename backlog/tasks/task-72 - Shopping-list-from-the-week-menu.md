---
id: TASK-72
title: Shopping list from the week menu
status: Done
assignee:
  - '@dave'
created_date: '2026-12-15T16:27:50Z'
updated_date: '2026-12-31T16:28:58Z'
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
- [x] #1 For a chosen week (default next week) the list holds the ingredients of every planned recipe dish, with the recipes each line came from; freezer dishes and dishes without a recipe are left out
- [x] #2 The same ingredient (normalized name) with the same unit is summed (2 x 200 g becomes 400 g); different units stay separate lines, no conversion between units
- [x] #3 A row linked to another recipe (TASK-90) is a normal line; it is left out when that recipe is planned in the same week itself, whose ingredients then count instead; a linked recipe is never added automatically
- [x] #4 A pantry flag per ingredient name (household setting, no stock or amounts): flagged lines are not on the list but in an 'Even checken' row, from which an editor can put one on this week's list; editors switch the flag on and off from the list; starts with salt, pepper, oil, sugar, flour, stock cubes, rice, couscous and dried herbs and spices
- [x] #5 Fixed groceries: a separate list in Mijn (name, optional count), always at the top of each week's list; starts with eieren, haverdrink and kwark
- [x] #6 Per line, remove it for this week; stored per week in D1 and shared between editors. Ticking off while shopping is per phone (localStorage, per week) and comes in Jules' UI slice; no tick is stored in D1
- [x] #7 'Kopieer lijst' copies the lines that are not taken off as plain text
- [x] #8 The list is plain data (name, amount, unit, source recipes, state) behind editor-only endpoints, so a Picnic adapter can build on it later; no Picnic code
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Decision (22 Dec): a Picnic integration is off for now, because Picnic's internal app API changes too often. AC #5 stays as a plain, export-friendly list model, but is no longer a Picnic requirement.

31 Dec (Vera, Dirk approved): scope widened with the Picnic design (picnic-bestellingen.md 'Suggested design boundary', ideas-later.md 2026-12-31) without any Picnic integration. The ACs above replace the earlier ones: ticks are shared per week in D1 instead of per device, and grouping by kind of product is not part of this slice (a stable alphabetical order instead).

Build (Dave): migration 0028 adds shopping_pantry (key = name in lower case without what is between brackets, seeded with salt, pepper, oils, sugar, flour, stock, rice, couscous and common dried herbs and spices), shopping_fixed (seeded eieren, haverdrink, kwark) and shopping_marks (week, line key: removed, ticked, added). The list itself is computed on request from the week menu (worker/db/shopping.ts) and never stored: dishes with a recipe that are not freezer dishes, each planned dish counts (a recipe twice is twice); lines summed per normalized name (lower case, single spaces, one apostrophe) and unit, amount ranges summed as ranges, rows without an amount add nothing; a line key is 'n:<name>|<unit>' or 'f:<fixed id>', stable within a week, so ticks and removals survive a reload and are shared. Amounts are the recipes' own (no scaling for guests or people away). Pantry matching ignores brackets ('bouillonblokje (kip)'), summing does not (variants stay apart). Editor-only endpoints under /api/menu/shopping (host check, private no-store): GET :week, PUT :week/marks, GET/PUT pantry, GET/POST/PUT/DELETE fixed. App: a fourth tab Boodschappen under Weekmenu (/weekmenu/boodschappen, default next week, arrows to switch), fixed groceries on top, an 'Even checken' row of chips (tap puts it on this week's list with a tick), per line tick, 'weghalen voor deze week' with 'Terugzetten', and per line 'In de voorraadkast'; Kopieer lijst copies the open, unticked lines as plain text. Mijn > Boodschappen lists the fixed groceries (add, remove) and the pantry (remove). UI follows Jules' sketch (design/boodschappen) where it fits the brief; not in this slice: grouping per kind of product (Jules' 1A, needs a category per ingredient; Dirk's choice 1 is open) and dragging the fixed groceries into an order (they keep the order they were added in). Ticks are shared per week in D1 as the brief says, not per device as the sketch says.

Vera's decision (31 Dec, before live): no shared ticking in D1. Removed the ticked column from migration 0028, the ticked field from the line and the mark body (a tick is refused with 400), and the tick button from the page; Kopieer lijst copies every line that is not taken off. Ticking off per phone (localStorage, per week) comes in Jules' UI slice. Nora's review of d129b60 (ready), noted, not fixed: (1) a fast double week switch can show the previous week's list under the new heading (MenuPage has the same pattern; marks still go to the right week); (2) switching 'In de voorraadkast' on moves only that row on screen, other rows with the same pantry name (another unit) follow after a reload; (3) a pantry line put on the list and then taken off keeps its chip pressed, and putting it back via the chip lands it under 'weggehaald' because the removed mark stays. Her nit on the misplaced TASK-74 comment in e2e/auth.spec.ts is fixed (the test moved above it). Local e2e: 'back on a recipe returns to where you came from' fails here, also on origin/main 955df1b without this slice.

Dirk's choices (31 Dec, via Vera): 1 grouping per kind of product, split off as TASK-93 (needs a category per ingredient name); 2 'deze week niet' shared per week on the server (as built), ticking off per phone in localStorage per week (Jules' UI slice); 3 fixed groceries on by default with the cross (as built); 4 'Open Picnic' after adding, for later.

Live 31 Dec 17:22 (16:22 UTC) with main 9679ae3 (run 52997849941), migration 0028_shopping_list applied. The first deploy (b1110d8) was held back by an unrelated e2e failure that slice 8 fixed.
<!-- SECTION:NOTES:END -->
