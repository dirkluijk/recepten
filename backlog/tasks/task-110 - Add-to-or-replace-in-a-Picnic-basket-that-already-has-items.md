---
id: TASK-110
title: Add to or replace in a Picnic basket that already has items
status: Done
assignee: []
created_date: '2027-01-01T00:24:21Z'
updated_date: '2027-01-01T00:39:13Z'
labels:
  - picnic
dependencies: []
ordinal: 110000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On 'Voeg N toe' in the Picnic preview the app first reads the basket (one call). Empty: add as now. Not empty: a dialog 'Er liggen al N producten in jullie mandje' with 'Voeg toe' (as now) or 'Vervang wat de app eerder toevoegde'. Replace removes only products the app added (claims with state added, all weeks) that are still in the basket, at most the count the app added; products added by hand are never touched, and there is no 'empty the basket'. Only Picnic's remove-product call, never checkout. The same uncertain logic as add: a 5xx or timeout is uncertain and is not repeated blindly. The old claims become 'removed' afterwards. Request from Dirk via Vera.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Adding first reads the basket in one call; an empty basket adds as before
- [x] #2 A basket with items asks: add, or replace what the app added before
- [x] #3 Replace removes only products the app added that are still in the basket, at most the count it added; products added by hand are never touched
- [x] #4 Only the remove-product call; a 5xx or timeout is uncertain and not repeated blindly; removed claims get state 'removed'
- [x] #5 Tests with mocks: empty basket, only hand-added, a mix, fewer in the basket than the app added, an error halfway
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Server: GET /api/menu/picnic/cart reads the Picnic cart once (GET /cart; count per product from the QUANTITY decorator of the line or article, after decorator_overrides) and returns { total, fromApp }. POST /api/menu/picnic/cart/replace reads the cart once more and, per product the app added (claims with state 'added', all weeks), removes min(what the app added, what is in the cart) with one POST /cart/remove_product. Claims go to 'removing' first; a clear answer makes them 'removed', a refusal puts them back to 'added', no answer (5xx, timeout) leaves them 'removing': reported as uncertain and never removed again blindly. An expired key or a block stops the rest. Products added by hand are never touched, and there is no clear call. Migration 0037 allows the states 'removing' and 'removed'; a later add of a 'removed' claim starts afresh, a 'removing' claim reads as uncertain in the preview. UI (PicnicBasket): 'Voeg N toe' first reads the basket; empty (or the read failing) adds as before; otherwise a dialog 'Er liggen al N producten in jullie mandje' with Annuleer, 'Vervang wat de app eerder toevoegde' (only when the app added something that is still there) and 'Voeg toe'. Replace then adds; when not everything could be taken out it adds nothing and says so. Picnic's cart JSON shape is from the picnic-api docs (Context7), not from a live call.

After Nora's first review: a claim only counts for Vervang when it was added after the household's last placed order. That time comes from one delivery-summaries call (all statuses but CANCELLED; the newest creationTime); claims from before it become 'ordered' and no longer show as in the basket. When the summaries cannot be read, the question offers only Voeg toe and the replace route refuses (502). Claims whose product is not in the basket when it is read become 'gone'. 'ordered', 'gone' and 'removed' can be added again; the preview hides them. Taking a claim over for removal checks meta.changes per claim, so two replaces at once remove a product once (test). Also: 'Probeer opnieuw' after a half-done Vervang reads the basket again and asks, instead of adding; Escape closes the question before the sheet.

After Nora's second review: the last order now comes from one raw POST /deliveries/summary (readOrderSummaries): the newest creation_time of an order that was not cancelled, so an extra order for the same delivery counts; the delivery's time when it lists no orders. A delivery that was not cancelled without any time makes the last order unknown: no Vervang. Test with an extra order. A claim only becomes 'gone' when it was added before the basket was read, so another editor's add that lands meanwhile stays 'added'. The question says 'Wat er al in het mandje lag, blijft staan.' when the app added nothing it can take out (or cannot tell).

Nora's review: ready on 695002a. Nits, not fixed: (1) the 'gone' check compares with added_at, set when a claim starts, not when Picnic accepts the add; another editor's Picnic call that runs across the basket read can still make a claim 'gone' (small window, at worst a product twice). (2) the fallback delivery_time.start is the delivery moment, usually in the future: if it is ever used, all claims become 'ordered' (safe for AC3, but the preview no longer shows 'al in je mandje'); creation_time is normally always there.
<!-- SECTION:NOTES:END -->
