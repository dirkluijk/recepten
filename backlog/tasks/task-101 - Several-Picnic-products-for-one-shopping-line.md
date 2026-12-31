---
id: TASK-101
title: Several Picnic products for one shopping line
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-31T20:50:56Z'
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
- [ ] #1 A remembered choice is a set of one to ten products, each with a count or null; existing choices are migrated as a set of one
- [ ] #2 PUT products takes a list of products (the single product body keeps working); GET products and the shopping lines return the set, with the first product also in the old fields
- [ ] #3 The preview gives every product of a line with its count (null: rounded from the line for a set of one, else one pack); resolve fills in price and availability per product
- [ ] #4 Adding to the cart claims per week, line and product, so each product is added once; only products of the line's choice or its proposal are taken; a line is in the cart when all its products are
- [ ] #5 Smart linking still proposes and saves one product per name, never over an existing choice
- [ ] #6 Tests and a changelog line
<!-- AC:END -->
