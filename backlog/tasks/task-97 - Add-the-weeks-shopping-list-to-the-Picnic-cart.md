---
id: TASK-97
title: Add the week's shopping list to the Picnic cart
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T18:11:51Z'
updated_date: '2026-12-31T18:40:41Z'
labels:
  - weekmenu
dependencies:
  - TASK-96
ordinal: 97000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Picnic step 3, the one button (Vera, 31 Dec, Dirk): 'Naar Picnic' builds a preview of every open line of the week's list with a product: the remembered choice, else the only product bought before, else the first available search result marked as a guess, which the editor can swap in the preview (a swap is remembered). The count is the number of packs, rounded up from the line's amount and unit and the pack size when that can be done reliably, else 1; fixed groceries use their count. Adding puts each product with its count in the household's Picnic cart, never checkout, with a result per line, idempotent per week, and added lines show 'In je Picnic-mandje' for everyone. Jules builds the preview sheet (boodschappen-design.md section 3).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A preview lists every open line of the week with a product and a source: chosen, bought before, guess or none; lines with a choice need no Picnic call, the others are resolved a few per call within the request budget
- [x] #2 The count of packs is rounded up from amount and unit against the pack size for grams, kilos, millilitres, litres and pieces, else 1; fixed groceries use their own count
- [x] #3 Adding sends add-to-cart per product id and count, nothing else (no checkout, order or payment), with a result per line (added, already, failed), a bounded number of products per call
- [x] #4 Adding is idempotent per week and line, also when two editors tap at once; a failed add can be tried again
- [x] #5 Lines that were added carry 'in cart' on the week's list for every editor
- [x] #6 The kill switch, an unlinked or expired account and Picnic's failures give plain messages; no key reaches the client; tests use mocked Picnic responses
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave): migration 0032 adds picnic_cart (week, line key, product id, count, state adding|added, added by, added at). Endpoints under /api/menu/picnic (editor-only, origin check, no-store, kill switch): POST basket {week} -> {week, lines: BasketLine[]} for every open line (not taken off) in list order, with the chosen product ('chosen') or 'pending', no Picnic call; POST basket/resolve {week, keys (max 3)} searches pending lines through the TASK-96 search with one budgeted client per call and gives 'bought-before' (the only available one), 'guess' (the first available product, bought before first, as Picnic orders them) or 'none'; a swap in the preview goes through PUT products and is remembered. Count (worker/picnic/packs.ts): packs rounded up from the line's amount (the upper end of a range) and unit against the pack text for g/kg, ml/cl/dl/l and pieces ('Per stuk', 'N stuks', '2 x 125 gram'), else 1, at most 20; fixed groceries their own count. POST cart {week, items: [{key, productId, count}] (max 10)} -> {results: [{key, status added|already|failed, error?}]}: per item a claim in picnic_cart (INSERT ... ON CONFLICT DO UPDATE only for an 'adding' claim older than two minutes), so a second tap or a second editor gets 'already'; then POST /cart/add_product {product_id, count} through the TASK-95 fetch adapter (not the library); success marks 'added', a failure frees the claim, an expired key is marked (conditional) and stops the rest, as does a block. ShoppingLine gets inCart (state 'added' for that week). Only add-to-cart: no remove, clear, checkout, order or payment. Jules builds the preview sheet; no changelog line until then.

Nora · picnic flagged a blocker ahead of her full verdict: a failed D1 update after a successful add freed the claim, and a claim taken over after two minutes could add twice. Fixed in 7fb2f60: the claim is read first; an add Picnic took is never freed (marking 'added' is tried three times, and a claim left 'adding' is never added blindly); only an add Picnic answered with an error frees the line; an add without an answer (network, timeout) becomes 'unknown'. An 'unknown' line or an 'adding' claim older than two minutes answers 'uncertain' ('Misschien staat dit al in je Picnic-mandje. Kijk in Picnic of voeg het toch toe.') and is only added again with force: true, taken over conditionally on the state and time read, so two forcing editors add once; a fresh 'adding' claim answers 'already'. Tests: D1 failing after an add, no answer from Picnic, a stale claim, a running claim. On Jules' request: basket/resolve also takes chosen lines and fills in price, image and availability from the search when the chosen product is in it (source stays 'chosen'; not found leaves them null).

Nora · picnic's full verdict (round 1): the blocker is the one fixed in 7fb2f60. Two belangrijk fixed: (1) POST cart checks every key against the open lines of that week's list (not taken off); a made-up or removed key fails with 'Deze regel staat niet (meer) op de lijst.' and nothing goes to Picnic; (2) a fixed grocery keeps its own count up to 99 (as Mijn allows) instead of being cut to 20, and the cart takes counts up to 99; only computed pack counts stop at 20, which the editor sees and can change in the preview.

Round 2 (Vera relaying Nora · picnic): (1) only a clear refusal frees a line: a 4xx Picnic answers before doing it (400, 404, 409, 422, 429, and 401/403); a 5xx, 408, a timeout or no answer is 'unknown', kept and shown as uncertain, never repeated without force (tests for 500, 504 and a timeout); (2) adding takes per line only the remembered choice or the product the preview proposed for it: basket/resolve stores its proposal per week and line in picnic_proposals (migration 0032), a swap in the preview goes through PUT products and so becomes the choice; anything else fails with 'Kies eerst een product voor deze regel.' before a claim or a Picnic call; together with the open-line check and the claim (already in the cart answers 'already'); (3) counts up to 99 as before (fixed groceries keep theirs).

Round 3 (Nora · picnic on cf93714..2ff1514): the 5xx blocker was already fixed in 810fbbd (5xx and 408 are 'unknown', tests for 500, 504 and a timeout). Belangrijk fixed: when Picnic took an add but marking it 'added' fails three times, the answer is 'uncertain' (not 'added'), the claim stays 'adding', answers 'already' while fresh and 'uncertain' once older than two minutes; test for that state.

Round 4 (Nora · picnic on cf93714..810fbbd): (1) three failing D1 writes after an add answer 'uncertain', was fixed in dd9c53b; (2) the stored state now reaches the list and the preview: ShoppingLine and BasketLine get cart: 'added' | 'adding' | 'uncertain' | null ('unknown', and 'adding' older than two minutes, read as 'uncertain'); inCart stays and equals cart === 'added'. Test with all four states.

Round 5 (Nora · picnic on cf93714..dd9c53b): the claim state per line was already in 62c9ac6 (cart on ShoppingLine and BasketLine; tested reopening with 'unknown' and a stale 'adding'). Also from her note: a retry during a fresh 'adding' claim no longer answers 'already' but 'adding' ('Dit wordt nu al toegevoegd. Kijk zo nog eens.'); 'already' only means in the cart.

Review rounds 5 and 6 (Nora · picnic): ready on 62c9ac6 and on 2f61f53. Live 31 Dec 19:35 (18:35 UTC) as 62c9ac6 (run 53017230696, migration 0032_picnic_cart applied) and 19:40 (18:40 UTC) as 2f61f53 (run 53017375341). 'Toch toevoegen' is force: true on POST cart (Vera agreed). Jules builds the preview sheet.

UI (Jules, src/menu/PicnicBasket.tsx): 'Naar Picnic · N' sits in a bar above the tab bar on a phone and beside the list on a computer, only when Picnic is linked; N counts the open lines not in the basket and not ticked off on this phone. 'Klaar met plannen' gets 'Naar Picnic' too (/weekmenu/boodschappen?picnic=1 opens the sheet). The sheet asks /basket, then /basket/resolve in threes for pending and chosen lines (ticked lines only on 'Toch mee'). Per line: product, pack, price, packs with - and + (1 to 99), 'Gok' and 'Wissel' (the TASK-96 chooser, which saves the choice), a cross to leave it out; lines without a product start off with 'Kies product'. One button 'Voeg N toe' sends /cart in tens. Results: 'N producten in je mandje' with 'Open Picnic'; partial with the names that did not work and 'Probeer opnieuw'; 'adding' and 'uncertain' named, the latter with 'Toch toevoegen' (force); a failed request with 'Kopieer lijst'. Lines show 'In je Picnic-mandje', 'Wordt toegevoegd' or 'Onzeker in Picnic' on the list, and uncertain lines get their own block in the sheet with 'Kijk in Picnic' and 'Toch toevoegen'. The half-done case is shown in the sheet rather than as a yellow line above the list.
<!-- SECTION:NOTES:END -->
