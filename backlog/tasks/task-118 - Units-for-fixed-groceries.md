---
id: TASK-118
title: Units for fixed groceries
status: To Do
assignee:
  - '@dave'
created_date: '2027-01-02T14:26:07Z'
labels:
  - weekmenu
  - api
  - picnic
dependencies: []
ordinal: 115000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A fixed grocery has only a count of packs. Give it a unit next to the count (stuk, pak, fles, zak, ... from the units list), so 'eieren 6 stuks' means six eggs, and count the Picnic packs from it, adding what the week's recipes need (Dirk, 2 Jan: 6 eggs plus 4 for pancakes is 10, so two boxes of 6 or one of 10, by the chosen product). Dogfooding round Dirk and Mira.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A fixed grocery has an optional unit from the units list next to its count; without one the count is packs, as now
- [ ] #2 The shopping list shows the fixed line with its unit
- [ ] #3 Packs: a count in pieces, weight or volume is added to the recipes' needs in the same kind and counted in packs of the chosen product; a count in a pack unit (pak, fles, zak, ...) is that many packs, plus the needs as before
- [ ] #4 Tests: eieren 6 stuks is one box of 6; with 4 eggs for pancakes two boxes of 6 or one of 10
- [ ] #5 Production: eieren 6 stuks, haverdrink 2 pak, kwark 1 pak, set through the app's own code
- [ ] #6 Mijn and the list set and show the unit (UI: Jules)
<!-- AC:END -->
