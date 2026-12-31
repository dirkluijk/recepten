---
id: TASK-93
title: 'Shopping list UI: grouped per kind of product, ticked per phone'
status: Done
assignee:
  - '@jules'
created_date: '2026-12-31T15:54:56Z'
updated_date: '2026-12-31T15:58:19Z'
labels:
  - weekmenu
dependencies:
  - TASK-94
ordinal: 93000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Jules' UI slice on top of TASK-72 (Vera, 31 Dec), following his design (boodschappen-design.md, decided by Dirk): headings per kind of product in a fixed order using the category key per line from TASK-94 (produce, dairy, protein, pantry, frozen, other; labels in the UI), changing the category and the pantry flag in the 'Meer over' sheet, ticking off per phone in localStorage per week, Nora's three UI suggestions from the TASK-72 review, the chips, Kopieer, Mijn > Boodschappen and the desktop layout. The line key ('n:<name>|<unit>' or 'f:<id>') is stable within a week.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Lines sit under a kind of product in a fixed order (Groente en fruit; Zuivel, kaas en eieren; Vlees, vis en vega; Houdbaar; Diepvries; Overig), from the category key per line (TASK-94), and an editor changes it in the 'Meer over' sheet
- [x] #2 Ticking off a line is kept per phone in localStorage, per week; Kopieer lijst leaves ticked and removed lines out
- [x] #3 Nora's TASK-72 suggestions are handled: no stale list after a fast week switch, the pantry switch moves every line with the same pantry name, and a chip shows the right state after its line is taken off
- [x] #4 Chips, the pantry sheet, Kopieer with its toast, Mijn > Boodschappen and the desktop layout follow Jules' design
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Headings: groupLines in ShoppingPage.tsx puts the fixed groceries first (with 'Wijzig' to Mijn), then the other lines under the six kinds in the order of shoppingCategories; categoryLabels holds the Dutch labels. Kopieer copies per heading, with a blank line between groups, and leaves out lines ticked off or taken off. Tapping a line opens a sheet with the kind as radio chips (PUT /api/menu/shopping/categories; every line with the same pantry key follows on screen), the pantry switch and 'Deze week niet'. Ticks live in src/menu/ticks.ts under recepten.shopping.ticked, an object of week to line keys; weeks more than two weeks back are dropped on write, nothing goes to the server. A group head shows 'n van m' once something in it is ticked. Nora's TASK-72 notes: a request counter drops answers of an earlier week; the pantry switch moves every line with the same pantryKey (shared/shopping.ts); taking off a pantry line that came from a chip clears its 'added' mark instead of setting 'removed', so it returns to its chip. From 1080 px Even checken is a sticky column on the right and the kinds run in two columns. Not done: dragging the fixed groceries into an order; Mijn > Boodschappen keeps Dave's layout. Unit tests in ShoppingPage.test.tsx; e2e at 390 light (a tick survives a reload, no horizontal scroll) and 1280 dark (Even checken beside the list).

Follow-up (Vera, Dirk): 'voorraadkast' is 'vaste voorraad' in the UI (butter lives in the fridge; it is about what is always in the house): the switch 'In de vaste voorraad', the Even checken hint, the Mijn heading and sub, the aria labels and toasts. Code identifiers keep 'pantry'; older changelog lines stay as they were.

Follow-up (Dirk, via Vera): 'Voeg toe' in Mijn > Boodschappen wrapped over two lines on an iPhone. The button now keeps its width and stays on one line, the name field gives way (min-width 0), and the placeholder is 'Bijv. brood' so it fits at 360 px. An e2e test checks those rules at 360 px dark, as Chromium shrinks inputs further than Safari and would not show the wrap itself.

Follow-up (Dirk, dogfood): a week without recipes showed a narrow hint under the fixed groceries. It is now an empty state of its own over the full width of the list column: 'Nog geen recepten op het menu voor deze week.' with a button 'Naar het weekmenu' to that week.
<!-- SECTION:NOTES:END -->
