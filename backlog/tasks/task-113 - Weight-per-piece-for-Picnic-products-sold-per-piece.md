---
id: TASK-113
title: Weight per piece for Picnic products sold per piece
status: Done
assignee:
  - '@dave'
created_date: '2027-01-01T13:29:15Z'
updated_date: '2027-01-01T13:59:58Z'
labels:
  - picnic
  - api
dependencies:
  - TASK-97
ordinal: 113000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A recipe asks for grams (1400 g broccoli) while the chosen Picnic product is sold per piece; the pack count then silently falls back to one. Keep a weight per piece on each remembered product, count the packs from it, and make an unknown weight visible instead of silently sending one.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each remembered product sold per piece (also in a set) has an optional weight per piece in grams; it starts from the pack text when that names a weight, else from a small table of common vegetables and fruit, else empty
- [x] #2 A line in g or kg with a product sold per piece gets ceil(grams / (weight x pieces per pack)) packs when the weight is known
- [x] #3 With the weight unknown the basket item says needsCount and keeps count 1; the UI asks to check the count before adding (UI: Jules)
- [x] #4 The weight can be changed with PUT /api/menu/picnic/products; leaving it out keeps the stored weight
- [x] #5 Tests: 1400 g broccoli at 450 g a piece is 4 packs; the table; unknown weight gives needsCount
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Server part (Dave). Migration 0039 adds picnic_product_items.piece_grams (1 to 5000, null = not set). The API gives 'pieceGrams' only on products sold per piece ('Per stuk', 'n stuk(s)', also with text after it): the stored weight, else a guess, else null. The guess is a weight named in the pack text divided by its pieces ('2 stuks, 300 g' is 150), else a table of common vegetables and fruit (worker/picnic/packs.ts) matched on whole words, longest first, by ingredient name and then by product name. Added to the table besides the brief: plurals, tomaat 100, sinaasappel 200, kiwi 80, zoete aardappel 300, butternut 1200, pompoen 1500, rode/witte kool 1000, savooiekool 800, ananas 1200, meloen 1200, granaatappel 300, venkelknol 300, kropsla 400. The guess is not stored, so it also covers products chosen before. PUT /api/menu/picnic/products takes products[].pieceGrams: a number sets it, null clears it, left out keeps the stored one for that product id. Packs: grams or kilos against a product sold per piece count as ceil(grams / (weight x pieces per pack)); also for a fixed grocery's recipe needs. A single product without its own count on a line in grams with no weight gets needsCount: true and count 1. Search results (guess, bought before) use the guess.

For Jules' UI: a basket item whose count follows a line in grams with a product sold per piece also has weight: { needGrams, pieceGrams } (pieceGrams null when not known, together with needsCount). A product is sold per piece when it has the pieceGrams field.

After Nora's review: the guess stays within 1 to 5000 grams (else null), the range PUT takes. A save that sends the guess back unchanged (the product sheet resends the whole set) stores nothing, so it stays a guess; only a different weight, or any weight over a stored one, is stored. Suggestions from the review, not done: a fixed grocery's recipe needs in grams against a product per piece without a weight still count as 0 packs (covered by the fixed part) without needsCount; weight has no pieces per pack, the UI reads that from quantity for packs like '6 stuks'.

Nora's re-review (afc30dc..1a07284): ready, no new findings. AC3 stays open for Jules' UI.

Follow-up on Vera's request (her message crossed with 1a07284, which Nora found ready): suggestion 1 done, a fixed grocery whose recipes need grams of a product per piece gets weight and, without a weight per piece, needsCount (its count stays the fixed packs, the grams are not counted). Suggestion 2 done: weight also has piecesPerPack. Guess and stored value stay in one field as in 1a07284: the guess is never stored when sent back unchanged, so no separate pieceGramsGuess field; agreed with Jules.

Nora's review of 200f5b8: ready.

Jules' UI is live in e888137 (CI green): the weight per piece in Kies product, and a count check for uncounted pieces in Naar Picnic.
<!-- SECTION:NOTES:END -->
