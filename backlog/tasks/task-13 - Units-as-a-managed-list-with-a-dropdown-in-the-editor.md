---
id: TASK-13
title: Units as a managed list with a dropdown in the editor
status: In Progress
assignee: []
created_date: '2026-12-12T18:31:00Z'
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
- [ ] #1 Units table seeded with about 25 units in singular with plural and optional kind (gewicht, volume, stuk)
- [ ] #2 Editors add, rename (also in every recipe) and reorder units in /beheer; a unit can only be deleted when no recipe uses it
- [ ] #3 The editor picks the unit from a searchable list with the most used first; paste-as-text maps to the list
- [ ] #4 Recipe, print and cooking mode show singular or plural depending on the (scaled) amount
- [ ] #5 A migration normalizes the existing units (bollen to bol, tenen to teen, stuks to stuk and so on) without losing a unit
- [ ] #6 Tests cover the API, the migration mapping, the display and the editor
<!-- AC:END -->
