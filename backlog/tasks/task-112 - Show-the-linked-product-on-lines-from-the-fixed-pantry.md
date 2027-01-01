---
id: TASK-112
title: Show the linked product on lines from the fixed pantry
status: Done
assignee: []
created_date: '2027-01-01T01:12:40Z'
updated_date: '2027-01-01T12:35:38Z'
labels:
  - picnic
  - bug
dependencies: []
ordinal: 112000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On the shopping list, a line for an ingredient that is in the fixed pantry (vaste voorraad, for example boter, azijn, kaneel) shows no linked Picnic product, while other lines show the product name, size and photo on the right. Lines from the fixed pantry should show their linked product too, the same way. Bug from Dirk (1 Jan 2027, screenshot: '50 g boter voor Apple crumble' without its product), for the next session.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A shopping line whose ingredient is in the fixed pantry shows its linked product (name, size, photo) like other lines
- [x] #2 A test covers a pantry line with a linked product
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The server already sent the product on pantry lines (withMarks sets it for every ingredient line). The list left it out: the row only got a product for lines that want one (TASK-100), and pantry lines never do. A pantry line put on the list now shows its linked product (name, size, photo) like other lines; without one it still shows no 'Kies product' and is not counted as missing. Ticked and removed lines stay as they were. The line sheet already showed the product. The 'Even checken' chips are unchanged (AC is about the line). Test in ShoppingMissing.test.tsx: 50 g boter from the pantry with a linked product.
<!-- SECTION:NOTES:END -->
