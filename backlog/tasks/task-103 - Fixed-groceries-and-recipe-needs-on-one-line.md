---
id: TASK-103
title: Fixed groceries and recipe needs on one line
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T22:26:05Z'
updated_date: '2026-12-31T22:46:42Z'
labels:
  - weekmenu
dependencies:
  - TASK-72
  - TASK-97
ordinal: 102000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Vera, 31 Dec (Dirk, dogfood). Until now a fixed grocery (eieren) and the same ingredient in the week's recipes were two lines on the list and two products in the Picnic proposal. Now they are one line: the fixed part plus the recipe part ('vast · 4 voor Pannenkoeken'). The Picnic count is the fixed packs (one by default, or the count from Mijn, or the week's count) plus the recipe part rounded up to packs of the chosen product (6 eggs fixed and 4 needed: 2 packs of 6). No automatic switch to another product. The fixed count can be changed per week on the list line and in the proposal. Jules builds the UI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A recipe line whose name (pantryKey) is a fixed grocery joins that fixed line: one line with the fixed part and the recipe needs with their recipes; no separate recipe line, also not in 'Even checken'
- [x] #2 The Picnic count of such a line is the fixed packs plus each recipe need rounded up to packs of the chosen product; a need that cannot be converted adds nothing; a product's own count from the choice still comes first
- [x] #3 The fixed part can be set per week (shared), standard one pack or the count from Mijn, and back to standard
- [x] #4 No automatic product switch; a hint for a bigger pack is left out for now (needs a search per line)
- [x] #5 Tests and a changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Before (checked): a fixed grocery and the same ingredient from a recipe were two lines ('f:<id>' and 'n:<name>|<unit>') and two products in Naar Picnic. Build (Dave): in getShoppingList a recipe line whose pantryKey equals a fixed grocery's joins that line: ShoppingLine.needs gets { amount, unit, recipes } per unit (in name/unit order), the line's recipes and links take theirs; the recipe line no longer exists, also not in Even checken. The fixed line's amount stays the fixed part: the week's count (shopping_marks.count, migration 0035, PUT marks { key: 'f:<id>', count: 1..99 | null }, only for 'f:' keys) or the count from Mijn; weekCount on the line says whether the week overrides it. Picnic (worker/picnic/cart.ts): a single product without its own count on a fixed line counts the fixed packs (amount, else 1) plus each need rounded up to packs of that product (packsFor in packs.ts; a need it cannot count, such as spoons against grams, adds nothing), at most 99; a product's own count from the choice still wins; in a set of several products each its own count or one pack, needs not added. BasketLine gets needs. Not done: the hint for a bigger pack ('Neem 10 eieren?'), as it needs a Picnic search per line; nothing switches products. Jules' tests got needs and weekCount. Changelog line at 23:30.

On Jules' request: a fixed line also carries fixedCount, its standard count from Mijn (null: one pack), so the sheet can say 'standaard 10'.

Review round 1 (Nora · picnic, via Vera), belangrijk fixed: pack counts are no longer cut to 20 per need (packsFor and packCount count every pack); the preview sums them in full and only cuts an item's total to 99, the most one add takes, with capped: true on the item and on the line (optional in the type so app code that builds items keeps compiling; the API always sends it). Tests: 6 fixed and 126 needed eggs in packs of 6 give 22; 1000 give 99 with capped.

UI (Jules): a fixed grocery with needs shows 'vast · 4 voor Pannenkoeken' under its name (built from needs per unit), and Kopieer adds the needs in brackets. Fixed lines open the line sheet too, with 'Deze week' - / + against 'standaard <fixedCount ?? 1>' and 'Terug naar standaard' (PUT marks { key, count }, null back to the standard); kinds and the pantry switch are left out there. In the Picnic proposal the product shows 'vast + 4 voor Pannenkoeken', and 'max. 99' when capped.

Review round 2 (Nora · picnic): ready on 2cd2575. Live 31 Dec 23:46 (22:46 UTC) as 9360e1a (run 53049531968), migration 0035_fixed_week_count applied. Jules builds the line text, the week count in the sheet and the needs in the proposal.
<!-- SECTION:NOTES:END -->
