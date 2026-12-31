---
id: TASK-97
title: Add the week's shopping list to the Picnic cart
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-31T18:11:51Z'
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
- [ ] #1 A preview lists every open line of the week with a product and a source: chosen, bought before, guess or none; lines with a choice need no Picnic call, the others are resolved a few per call within the request budget
- [ ] #2 The count of packs is rounded up from amount and unit against the pack size for grams, kilos, millilitres, litres and pieces, else 1; fixed groceries use their own count
- [ ] #3 Adding sends add-to-cart per product id and count, nothing else (no checkout, order or payment), with a result per line (added, already, failed), a bounded number of products per call
- [ ] #4 Adding is idempotent per week and line, also when two editors tap at once; a failed add can be tried again
- [ ] #5 Lines that were added carry 'in cart' on the week's list for every editor
- [ ] #6 The kill switch, an unlinked or expired account and Picnic's failures give plain messages; no key reaches the client; tests use mocked Picnic responses
<!-- AC:END -->
