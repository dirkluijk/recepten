---
id: TASK-101
title: Several Picnic products for one shopping line
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T20:50:56Z'
updated_date: '2026-12-31T21:08:50Z'
labels:
  - weekmenu
dependencies:
  - TASK-97
ordinal: 100000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Vera, 31 Dec (Dirk approved): a shopping line such as 'groente (paprika, courgette, ui, aubergine)' needs several Picnic products. The remembered choice per ingredient name becomes a set of 1..N products, each with a count (null: rounded from the line as now). Existing single choices keep working as a set of one. PUT products takes a list; the preview, resolve and the cart handle each product as its own item, with the idempotent claim per line and product. Smart linking keeps proposing one product. Jules builds the multi-select in the product sheet and the sub-lines in the preview.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A remembered choice is a set of one to ten products, each with a count or null; existing choices are migrated as a set of one
- [x] #2 PUT products takes a list of products (the single product body keeps working); GET products and the shopping lines return the set, with the first product also in the old fields
- [x] #3 The preview gives every product of a line with its count (null: rounded from the line for a set of one, else one pack); resolve fills in price and availability per product
- [x] #4 Adding to the cart claims per week, line and product, so each product is added once; only products of the line's choice or its proposal are taken; a line is in the cart when all its products are
- [x] #5 Smart linking still proposes and saves one product per name, never over an existing choice
- [ ] #6 Tests and a changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave): migration 0034 adds picnic_product_items (key, position, product, count 1..99 or null), moves every existing choice into it as a set of one and drops the product columns from picnic_products (which keeps who chose and when); picnic_cart is rebuilt with (week, line, product) as key. PicnicChoice gets products (in order); productId, name, brand and quantity stay as the first product. PUT products takes { name, products: [...] } (1..10, no product twice, count 1..99 or null) or as before { name, product | null }; one batch replaces the set. BasketLine gets items (product, count, cart state per product); product and count stay the first item. Count: a fixed grocery its own count, else the product's count, else for a set of one the packs the line needs, else one pack. Resolve fills price, image and availability per chosen product when the search has it. POST cart: one item per product, the claim per week, line and product; a line with a choice takes only its products, a line without only the preview's proposal; CartResult gets productId. ShoppingLine.cart / inCart: 'added' only when all products of the choice are in the cart. Smart linking (TASK-98) saves one product in the new tables, in one batch, and still never over a choice. Jules' tests got the new required fields. Changelog: no line yet, as nothing changes on screen before Jules' multi-select; he adds it with the UI.

Review round 1 (Nora · picnic), belangrijk fixed: the count of a product is its own count first; without one, in a set of several, one pack; a single product without one follows the line (a fixed grocery's count, else the packs the amount needs). Test: a fixed grocery with count 4 and the set [2, null] gives 2 and 1; a single product of a fixed grocery with count 3 gives 3.

Review round 2 (Nora · picnic): ready on a126fa4. Rebased on Jules' 09cb6cd, whose newer tests needed the products field on PicnicChoice (7fcc56c, test data only). Live 31 Dec 22:08 (21:08 UTC) as 7fcc56c (run 53037640215), migration 0034_picnic_product_sets applied. Jules builds the multi-select and adds the changelog line with it.

UI (Jules): the product chooser ticks products (tap toggles) and lists them on top under 'Gekozen', each with - and + for its packs ('auto' while null); 'Bewaar' / 'Bewaar N' sends PUT products { name, products }, 'Wis keuze' sends { name, product: null }. A line with more products shows 'N producten' and their names; the line sheet the same. In the proposal each item is a row of its own with 'voor <ingredient>', its own packs and cross; cart items go per product and results are matched on key and productId. 'Wissel' in the proposal replaces all rows of that line with the chosen products, priced from the search.
<!-- SECTION:NOTES:END -->
