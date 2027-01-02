---
id: TASK-119
title: Scale a dish without its own servings up to the day's eaters
status: In Progress
assignee:
  - '@dave'
created_date: '2027-01-02T16:41:42Z'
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
- [ ] #1 A dish on the week menu gives effectiveServings: its own number when set; else the day's eaters (household at home plus guests) when they are more than the recipe's upper bound; else null (the recipe as written). Free text, a recipe without servings and a day with nobody home give null
- [ ] #2 The shopping list scales each dish by effectiveServings against the recipe (a range from its middle, as before), so guests scale up and nothing scales down without an own number; the source names the number when it scales
- [ ] #3 An own number still wins, also below the recipe; existing weeks read the same unless their day has more eaters than the recipe
- [ ] #4 Tests; the Picnic counts follow the scaled amounts
<!-- AC:END -->
