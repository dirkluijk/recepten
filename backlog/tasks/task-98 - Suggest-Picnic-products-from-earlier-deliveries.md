---
id: TASK-98
title: Suggest Picnic products from earlier deliveries
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T18:41:58Z'
updated_date: '2026-12-31T18:58:33Z'
labels:
  - weekmenu
dependencies:
  - TASK-96
ordinal: 98000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Smart linking (Vera, 31 Dec, Dirk approved): read the products of the household's earlier Picnic deliveries, match them to the ingredient names of the book and the fixed groceries, and show a review list in Mijn > Boodschappen ('N voorstellen') with ingredient -> product per row, each ticked or not, and one 'Leg vast' button. Text matching first; the model only for doubtful cases, within the daily AI budget. Nothing is saved without 'Leg vast', and existing choices are never overwritten. Jules lays out the review list.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Reading earlier deliveries uses Picnic's delivery summaries and a bounded number of deliveries per call, within the request budget
- [x] #2 Ingredient names (book and fixed groceries, by pantryKey) without a choice are matched to bought products by normalized text: whole words, Dutch plurals; a single or clearly most-bought candidate is sure
- [x] #3 Doubtful names (several candidates) go to the model in one call within the AI budget, which may only pick one of the candidates or none; without budget they are offered as doubtful
- [x] #4 The suggestions are returned, never stored; 'Leg vast' saves only the ticked ones, and never over an existing choice
- [x] #5 Editor-only endpoints with the kill switch, plain messages, no Picnic key to the client; tests use mocked Picnic and AI answers
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave): Picnic calls through picnic-api's delivery service on the budgeted client (20 requests per call): POST /deliveries/summary with ['COMPLETED'], then GET /deliveries/<id> for the latest 8 (9 requests, plain JSON). Every distinct product id per delivery counts once (times bought). worker/picnic/match.ts: names are the book's ingredient names plus the fixed groceries by pantryKey, without the ones that have a choice; words without accents and case; each word of the name must be a whole word of the product name or its Dutch plural (+en, +s, +n, +eren for ei); one candidate, or a top one bought at least twice and twice as often as the next, is 'sure', else 'doubt' with up to 3 alternatives. Doubtful names (max 25) go in one call to the model of the step links (GLM-4.7-flash, tool pick_products), counted in the shared daily AI budget (reserve 20 neurons); it may only pick one of that name's candidates or none ('ai'); without budget, on a timeout or an error they stay 'doubt' and the call still answers. POST /api/menu/picnic/history/suggestions -> { deliveries, suggestions: [{ key, name, product {id, name, brand: null, quantity}, timesBought, confidence sure|ai|doubt, alternatives }] }, never stored. POST /api/menu/picnic/history/confirm { items (max 100) } -> { saved, skipped }: INSERT ... ON CONFLICT DO NOTHING per pantryKey, so an existing choice is never overwritten. budgetedClient and failure are now shared from products.ts. No changelog line until Jules' review list.

Review round 1 (Nora · picnic), belangrijk fixed: Dutch plurals with spelling changes, either way round: a long vowel before the last consonant loses a letter (tomaat/tomaten, winterpeen/winterpenen, boon/bonen), f and s become v and z (druif/druiven, kaas/kazen), a short vowel doubles the consonant (kip/kippen), and 's is read as s (paprika's/paprika). A word inside a compound still does not match (tomaat is not tomatenpuree). Tests for each.

Review round 2 (Nora · picnic): ready. Live 31 Dec 19:58 (18:58 UTC) as fbc9fc4 (run 53019904156), no migration. Jules builds the review list in Mijn > Boodschappen.

UI (Jules, src/menu/PicnicHistory.tsx): under the Picnic link in Mijn > Boodschappen, only when linked, 'Slim koppelen' asks for suggestions and shows 'Ik kijk in jullie laatste 8 bestellingen…' meanwhile. 'N voorstellen' lists per ingredient the product, pack and times bought with 'Zeker' (sure), 'Gok' (ai) or 'Twijfel' (doubt); sure and ai start ticked, doubt starts off and shows its alternatives as radio options. 'Wissel' opens the TASK-96 chooser, which saves at once. 'Leg N vast' confirms the ticked ones with brand null and then says 'N producten onthouden.'. Empty: 'Alles is al gekoppeld.' or 'Geen bestellingen gevonden.'; errors show the server's sentence. No product images: the suggestions carry none.
<!-- SECTION:NOTES:END -->
