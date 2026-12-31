---
id: TASK-93
title: Shopping list grouped per kind of product
status: To Do
assignee: []
created_date: '2026-12-31T15:54:56Z'
labels:
  - weekmenu
dependencies:
  - TASK-72
ordinal: 93000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dirk chose grouping per kind of product (Jules' 1A in boodschappen-design.md, 31 Dec) for the TASK-72 shopping list. Needs a category per ingredient: a household setting per normalized ingredient name (like the pantry flag), with a starting mapping for common names and a way for an editor to set or change it from the list. Lines without a category go under 'Overig'. Copy keeps the grouping.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each line of the week's list sits under a kind of product, in a fixed order: groente en fruit, zuivel en kaas, vlees vis en vega, houdbaar, diepvries, overig
- [ ] #2 The kind of product is set per normalized ingredient name for the household, starts from a mapping of common names, and an editor changes it from the list
- [ ] #3 Kopieer lijst keeps the grouping in the plain text
- [ ] #4 UI follows Jules' design; the model stays plain data for a later Picnic adapter
<!-- AC:END -->
