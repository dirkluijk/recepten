---
id: TASK-72
title: Shopping list from the week menu
status: To Do
assignee: []
created_date: '2026-12-15T16:27:50Z'
updated_date: '2026-12-22T14:54:43Z'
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
- [ ] #1 For a chosen week (default next week), the list holds the ingredients of every planned recipe dish; freezer dishes and dishes without a recipe are left out
- [ ] #2 The same ingredient with the same unit is summed (2 x 200 g becomes 400 g); different units stay separate lines
- [ ] #3 Lines are grouped, for example by kind of product, with a stable order
- [ ] #4 Lines can be ticked off and stay ticked on this device until the list changes
- [ ] #5 The list model is plain data (name, amount, unit, recipes it came from) that can be exported later, for example to Picnic
- [ ] #6 The list is private to editors, like the week menu
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Decision (22 Dec): a Picnic integration is off for now, because Picnic's internal app API changes too often. AC #5 stays as a plain, export-friendly list model, but is no longer a Picnic requirement.
<!-- SECTION:NOTES:END -->
