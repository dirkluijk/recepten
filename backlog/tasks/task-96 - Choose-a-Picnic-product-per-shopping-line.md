---
id: TASK-96
title: Choose a Picnic product per shopping line
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-31T17:39:09Z'
labels:
  - weekmenu
dependencies:
  - TASK-95
ordinal: 96000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Picnic step 2 (Vera, 31 Dec): with the household's Picnic account linked (TASK-95), an editor searches Picnic for a shopping line and picks a product; the choice is remembered per normalized ingredient name for the household, so later weeks reuse it. For a line without a choice the app proposes the one product bought before, if there is exactly one. No cart writes in this slice. Jules builds the product sheet in the UI on this API.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An editor-only search under /api/menu/picnic/ returns products with id, name, brand, pack size, price, availability and an image URL only when Picnic gives one (shown, never stored), with products bought before (Picnic's RFY section) as a separate group on top
- [ ] #2 A chosen product (id, name, pack size, when and by whom) is stored per normalized ingredient name for the household and can be cleared
- [ ] #3 For a name without a choice, the proposal is the only available product bought before, otherwise none
- [ ] #4 No cart, order or payment calls; the kill switch and an unlinked or expired account turn the endpoints off with a plain message; no Picnic key reaches the client
- [ ] #5 Each call makes a bounded number of Picnic requests (proposals for a few names per call)
- [ ] #6 Tests use mocked Picnic responses
<!-- AC:END -->
