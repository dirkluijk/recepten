---
id: TASK-13
title: Units as a managed list with a dropdown in the editor
status: Done
assignee: []
created_date: '2026-12-12T18:31:00Z'
updated_date: '2026-12-12T18:37:38Z'
labels:
  - mvp
dependencies: []
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Units become a table (singular, plural, order, optional kind for later conversion and calories) that editors manage in /beheer next to chapters and labels. The editor picks a unit from a searchable list with the most used first, paste-as-text maps to the list, and amounts show the singular or plural unit for the scaled amount. A migration normalizes the units of the imported recipes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Units table seeded with about 25 units in singular with plural and optional kind (gewicht, volume, stuk)
- [x] #2 Editors add, rename (also in every recipe) and reorder units in /beheer; a unit can only be deleted when no recipe uses it
- [x] #3 The editor picks the unit from a searchable list with the most used first; paste-as-text maps to the list
- [x] #4 Recipe, print and cooking mode show singular or plural depending on the (scaled) amount
- [x] #5 A migration normalizes the existing units (bollen to bol, tenen to teen, stuks to stuk and so on) without losing a unit
- [x] #6 Tests cover the API, the migration mapping, the display and the editor
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0007 adds the units table (name in singular, plural, kind gewicht/volume/stuk or none, position) with 26 units, and normalizes ingredients.unit: gr to g, bollen/bolletje to bol, tenen to teen, st/stuks to stuk, zakje(s) to zak, potje to pot, plakjes to plak, blaadjes to blad, snufje to snuf, scheutje to scheut, stronken to stronk (added as a unit). Any other unit still in use becomes a unit of its own, so nothing is lost: on the imported book that is only 'mg' (Geroosterde aubergine, 50 mg saffraan); Dirk keeps it as written and mg stays in the list (2026-12-12). 'Geen' is no unit (NULL), not a row.

ingredients.unit keeps the singular name instead of a foreign key, so the recipe API and the import keep their shape; renaming a unit updates the ingredients in the same batch. GET /api/units is public (with usage, cached for offline), /api/edit/units adds, renames, reorders (PUT /order with every id) and deletes only unused units (409 with the number of recipes). Recipe writes refuse units that are not in the list.

App: unitLabel shows the plural when the shown amount (rounded to quarters, upper end of a range) is above 1, in the recipe page, print and cooking mode. The editor's unit field is a datalist (native, searchable) with the most used units first and 'enkelvoud / meervoud' as label; empty means geen. Plural and alias input (tenen, stuks, zakje, gram, eetlepels) maps to the list, unknown units get a message to add them in Beheer. Paste-as-text maps to the list the same way. /beheer has a section Eenheden with name, plural, kind, usage, up and down, Bewaar and Verwijder (disabled while used).
<!-- SECTION:NOTES:END -->
