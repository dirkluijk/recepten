---
id: TASK-106
title: Polish the Picnic proposal after review
status: Done
assignee:
  - '@jules'
created_date: '2026-12-31T23:27:42Z'
labels:
  - weekmenu
  - ui
dependencies:
  - TASK-97
  - TASK-101
ordinal: 106000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The client points of GPT-6.3 Astra's review of the shopping list (review-boodschappen.md, 1 Jan): the Picnic proposal and restoring choices. Each point was checked against the code first; all five hold.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A late search answer in the proposal keeps packs and crosses changed by hand, and leaves a line chosen anew with Wissel alone
- [x] #2 Ongedaan maken after Wis in Gekoppelde producten puts the whole set back, with its counts
- [x] #3 Wissel in the proposal works out the packs again for the new product
- [x] #4 Overslaan is there in the Kies nu walk also for a single line
- [x] #5 Uncertain products are offered again per product, with force, and only those
- [x] #6 A test per point
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
1. PicnicBasket rows carry edited (packs or cross by hand) and swapped (Wissel). replaceLines keeps edits and swapped lines for a late answer, and takes a fresh answer whole. 2. restoreChoice sends products with their counts instead of the first product. 3. After Wissel the line is asked from /basket/resolve again and replaced fresh, so the server's packs for the new product count. 4. The queue knows whether it is a walk (Kies nu, Naar Picnic): then Overslaan shows also for one line; a line's own 'Kies product' has none. 5. Lines are split per product by their cart state: added and adding count in the notes, uncertain ones go to the Onzeker block as rows of their own (Toch toevoegen sends only those, with force) and leave it when they went in; only products with no cart state are rows to add. Point 6 of the review (reused fixed line ids) is server work: TASK-107.
<!-- SECTION:NOTES:END -->
