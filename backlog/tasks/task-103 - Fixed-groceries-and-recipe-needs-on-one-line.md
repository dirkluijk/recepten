---
id: TASK-103
title: Fixed groceries and recipe needs on one line
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-31T22:26:05Z'
labels:
  - weekmenu
dependencies:
  - TASK-72
  - TASK-97
ordinal: 102000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Vera, 31 Dec (Dirk, dogfood). Until now a fixed grocery (eieren) and the same ingredient in the week's recipes were two lines on the list and two products in the Picnic proposal. Now they are one line: the fixed part plus the recipe part ('vast · 4 voor Pannenkoeken'). The Picnic count is the fixed packs (one by default, or the count from Mijn, or the week's count) plus the recipe part rounded up to packs of the chosen product (6 eggs fixed and 4 needed: 2 packs of 6). No automatic switch to another product. The fixed count can be changed per week on the list line and in the proposal. Jules builds the UI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A recipe line whose name (pantryKey) is a fixed grocery joins that fixed line: one line with the fixed part and the recipe needs with their recipes; no separate recipe line, also not in 'Even checken'
- [ ] #2 The Picnic count of such a line is the fixed packs plus each recipe need rounded up to packs of the chosen product; a need that cannot be converted adds nothing; a product's own count from the choice still comes first
- [ ] #3 The fixed part can be set per week (shared), standard one pack or the count from Mijn, and back to standard
- [ ] #4 No automatic product switch; a hint for a bigger pack is left out for now (needs a search per line)
- [ ] #5 Tests and a changelog line
<!-- AC:END -->
