---
id: TASK-117
title: Block unavailable Picnic products
status: Done
assignee:
  - '@dave'
created_date: '2027-01-02T14:26:03Z'
updated_date: '2027-01-02T14:39:17Z'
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
- [x] #1 Resolve reads each chosen product's availability from the search and remembers it per product; the list and the basket show the last known state without a Picnic call
- [x] #2 A chosen product known to be unavailable is marked unavailable on its shopping line and on its item and line in the proposal
- [x] #3 POST cart refuses the whole request with 400 and a plain reason naming the products while any item is a product known to be unavailable
- [x] #4 Kill switch, request budget and editor-only access as before; tests use mocked Picnic answers
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave): migration 0041 adds picnic_availability (product id, available 0/1, checked_at). basket/resolve writes it in one batch for every chosen product it finds in Picnic's search (available or not); a product the search does not return keeps its last known state. Without a Picnic call the last known state reaches the list and the basket: PicnicChoiceProduct.unavailable and ShoppingLine.unavailable (both only sent when true, so other lines look as before), BasketItem.unavailable (from the live search in resolve, else the last known) and BasketLine.unavailable (any item). POST cart first checks every item on an open line against picnic_availability and refuses the whole request with 400 'Niet leverbaar: <names>. Wissel het product of haal de regel weg.' before any claim or Picnic call. Proposals (bought before or guess) are only ever available products, so they are not written. Kill switch, budget and access unchanged (same endpoints). No changelog line: Jules (dark theme) adds it with the UI.

Review (Nora · picnic): ready on fa32046. Live 2 Jan 15:38 (14:38 UTC) as fa32046 (run 53310917471), migration 0041_picnic_availability applied. Jules (dark theme) builds the badge, Wissel and the disabled Voeg toe, with the changelog line.
<!-- SECTION:NOTES:END -->
