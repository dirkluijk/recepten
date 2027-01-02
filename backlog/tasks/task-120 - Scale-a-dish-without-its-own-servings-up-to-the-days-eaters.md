---
id: TASK-120
title: Scale a dish without its own servings up to the day's eaters
status: Done
assignee:
  - '@dave'
created_date: '2027-01-02T16:41:42Z'
updated_date: '2027-01-02T16:54:49Z'
labels:
  - weekmenu
dependencies:
  - TASK-114
ordinal: 117000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dirk's decision (Vera, 2 Jan): a planned dish without its own number of eaters is made for max(the recipe's servings, the day's eaters): never scaled down automatically, scaled up for guests. Everywhere the same: the week menu shows that number in grey ('Voor 4 personen'), the recipe link carries ?p only when it differs from the recipe, and the shopping list scales with it. Server here; Jules builds the stepper and the recipe link.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A dish on the week menu gives effectiveServings: its own number when set; else the day's eaters (household at home plus guests) when they are more than the recipe's upper bound; else null (the recipe as written). Free text, a recipe without servings and a day with nobody home give null
- [x] #2 The shopping list scales each dish by effectiveServings against the recipe (a range from its middle, as before), so guests scale up and nothing scales down without an own number; the source names the number when it scales
- [x] #3 An own number still wins, also below the recipe; existing weeks read the same unless their day has more eaters than the recipe
- [x] #4 Tests; the Picnic counts follow the scaled amounts
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave · MVP): effectiveServings(recipe servings, own, day's eaters) in shared/plan.ts: own number when set; else the day's eaters (household at home plus guests, as eaters() in the same file) when more than the recipe's upper bound (max, else min); else null. Null for a recipe without servings or a day with nobody home; free text and a deleted recipe give null. GET week (and the history) give effectiveServings on every dish (optional in the TS type for older fixtures). The shopping list reads the day's away/guests with each dish and scales by servingsFactor(recipe, effectiveServings), so a range still counts from its middle above its upper bound (3-4 for 5 is 5/3.5); ShoppingSource.servings names it when it scales (unchanged rule: factor not 1). Picnic counts follow the scaled amounts. Existing weeks read the same unless a day has more eaters than the recipe's upper bound. Full e2e locally: 99 passed. Changelog line at 17:50. Jules builds the grey stepper and ?p on the recipe link.

Review (Nora · picnic): ready on d2bb1a8 and on the renumbering 2679d07. Live 2 Jan 17:54 (16:54 UTC) as 61914b8 (run 53327221686), no migration. Jules builds the grey stepper, ?p on the recipe link, and the same rule in the day sheet with shared/plan.ts.
<!-- SECTION:NOTES:END -->
