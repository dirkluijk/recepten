---
id: TASK-114
title: Servings per planned dish
status: In Progress
assignee:
  - '@dave'
created_date: '2027-01-01T13:48:35Z'
updated_date: '2027-01-01T13:59:58Z'
labels:
  - weekmenu
  - api
dependencies:
  - TASK-113
ordinal: 114000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A planned dish makes the whole recipe today. Let a dish on a day be made for its own number of eaters, and scale its ingredients on the shopping list by it, before they are counted in Picnic packs or pieces. Example: Gele currysoep (3 p, 600 g broccoli) and Chicken casserole (4 p, 800 g), both for 2, need 800 g broccoli, 2 pieces at 450 g; as planned now 1400 g, 4 pieces.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A planned dish has an optional number of eaters (1 to 50); null makes the whole recipe, as now
- [x] #2 Editors set it through the day and week PUT; a dish saved without it keeps what the same recipe had on that day
- [x] #3 The shopping list scales a dish's ingredients by eaters / recipe servings (a range counts from its middle), also a linked recipe made with it, before packs and pieces are counted
- [x] #4 Existing weeks work unchanged, as it is worked out when the list is read
- [x] #5 Acceptance test: the example above gives 800 g and 2 pieces, and 1400 g and 4 pieces without eaters
- [ ] #6 The week menu shows and sets it (UI: Jules)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Server part (Dave). Migration 0040 adds menu_dishes.servings (1 to 50, null = the whole recipe). GET week/day gives servings on every dish (optional in the TS type, so older fixtures stay valid). PUT /api/menu/days/:date and /api/menu/weeks/:week take dishes[].servings: a number sets it, null goes back to the recipe, left out keeps what the same recipe had on that day before the save (by date and recipe, so saves that do not know the field, or reorder a day, keep it; a dish moved to another day takes its servings only when the client sends them). Only recipe dishes keep a number; free text gets null. Editor-only like the rest of the menu API. The shopping list scales per dish by servingsFactor from src/lib/amount.ts, the same as the cook page: a range in the recipe counts from its middle (4-6 for 3 is a half), chosen over the lower bound to match what the cook page shows. A recipe without servings is not scaled. A linked recipe made with the dish is scaled by the same factor (its one batch goes with the dish); a bought linked row is a row of the dish and scales too. Scaling happens before the sums, so packs and pieces are counted from the scaled grams. Amounts without a unit (2 uien for 4, 1 for 2) become fractions where they do not divide; the list shows them as the amount formatting does.

Nora's review (a01df30): ready. Taken along after it: the same recipe twice on a day keeps each dish's servings in order (the first the first one's, the second the second one's) instead of one arbitrary value; a dish whose recipe was deleted shows no servings; tests for a range in the recipe (from the middle), a recipe without servings (not scaled) and a bought linked row (scaled with its dish).

For Jules' 'voor Chili (2 p)': a shopping line's sources (ShoppingSource) carry servings when the dish has its own number of eaters, also via a made linked recipe. A recipe planned twice in a week stays one source, with the first dish's servings (or none when the first has none).

Source servings only when they scale the recipe (factor not 1): not for the recipe's own number, nor for a recipe without servings, so the UI can show them as they come.

Nora's review of the source servings (c29ee60..835ccfc): ready. Open suggestion: no test yet for servings on the source of a made linked recipe.
<!-- SECTION:NOTES:END -->
