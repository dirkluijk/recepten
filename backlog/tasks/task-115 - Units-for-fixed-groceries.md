---
id: TASK-115
title: Units for fixed groceries
status: In Progress
assignee:
  - '@dave'
created_date: '2027-01-02T14:26:07Z'
updated_date: '2027-01-02T15:53:10Z'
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
- [x] #1 A fixed grocery has an optional unit from the units list next to its count; without one the count is packs, as now
- [x] #2 The shopping list shows the fixed line with its unit
- [x] #3 Packs: a count in pieces, weight or volume is added to the recipes' needs in the same kind and counted in packs of the chosen product; a count in a pack unit (pak, fles, zak, ...) is that many packs, plus the needs as before
- [x] #4 Tests: eieren 6 stuks is one box of 6; with 4 eggs for pancakes two boxes of 6 or one of 10
- [x] #5 Production: eieren 6 stuks, haverdrink 2 pak, kwark 1 pak, set through the app's own code
- [ ] #6 Mijn and the list set and show the unit (UI: Jules)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Server part (Dave). Migration 0042 adds shopping_fixed.unit. FixedGrocery.unit (optional in the TS type, always sent) is a unit name from the units table, stored with its spelling there (matched case-insensitively); an unknown unit is a 400. POST/PUT take unit: left out keeps the stored one on PUT (Mijn's current save sends only name and count), null clears it; a grocery without a count has no unit. The fixed line on the list carries it as line.unit, the amount stays { min: count }; a week count is in the same unit. Picnic packs (worker/picnic/cart.ts): with a unit of pieces, weight or volume (stuk, g, kg, ml, l; the ones packs.ts reads) the fixed part is added to the recipes' needs of the same kind and the sum counted in packs of the chosen product; needs of another kind add their own packs as before. Without a unit, or with a pack unit (pak, fles, zak, blik, pot, ...), the count is packs plus the needs, as before. A fixed count that cannot be counted in the product (6 stuks against a 500 gram pack) is one pack with needsCount. A fixed line without a product shows its count only when it is in packs. weight.needGrams on a fixed line is still only the recipes' part.

After Nora's review (belangrijk): renaming a unit in Beheer renames it on fixed groceries too, in the same batch; a unit a fixed grocery uses cannot be deleted (409, like one a recipe uses); a save that leaves the unit out keeps the stored one without checking it again. Test in worker/units.test.ts. Suggestion, not done: count is 1 to 99, so in g or ml only 99 fits ('kwark 500 g' does not); kg and l whole numbers work, and the production values are in stuk and pak.

Nora's re-review (44440a0): ready. AC5 (production) and AC6 (UI, Jules) open.

Production, 2 Jan 16:53 (15:53 UTC): eieren 6 stuk, haverdrink 2 pak, kwark 1 pak, set with updateFixed through a one-off script (wrangler getPlatformProxy, remote D1) after a read-only run; Sinaasappels (15, no unit) left as it was. The script was not committed.
<!-- SECTION:NOTES:END -->
