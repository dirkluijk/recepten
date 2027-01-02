---
id: TASK-117
title: Block unavailable Picnic products
status: In Progress
assignee:
  - '@dave'
created_date: '2027-01-02T14:26:03Z'
labels:
  - weekmenu
dependencies:
  - TASK-97
ordinal: 115000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Vera, 2 Jan (Dirk): Picnic products that cannot be delivered are marked unavailable on the week's list and in the Naar Picnic proposal, and adding them is refused on the server, so 'Voeg toe' only works once each such product is swapped or taken off. Availability comes from Picnic's search in resolve; the list and the basket show the last known state without calling Picnic. Jules (dark theme) builds the UI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Resolve reads each chosen product's availability from the search and remembers it per product; the list and the basket show the last known state without a Picnic call
- [ ] #2 A chosen product known to be unavailable is marked unavailable on its shopping line and on its item and line in the proposal
- [ ] #3 POST cart refuses the whole request with 400 and a plain reason naming the products while any item is a product known to be unavailable
- [ ] #4 Kill switch, request budget and editor-only access as before; tests use mocked Picnic answers
<!-- AC:END -->
