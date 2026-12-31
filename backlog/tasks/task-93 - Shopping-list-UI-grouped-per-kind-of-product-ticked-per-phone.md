---
id: TASK-93
title: 'Shopping list UI: grouped per kind of product, ticked per phone'
status: To Do
assignee:
  - '@jules'
created_date: '2026-12-31T15:54:56Z'
updated_date: '2026-12-31T15:57:17Z'
labels:
  - weekmenu
dependencies:
  - TASK-72
ordinal: 93000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Jules' UI slice on top of TASK-72 (Vera, 31 Dec), following his design (boodschappen-design.md, decided by Dirk): grouping per kind of product with a client-side word list per normalized ingredient name (no server category for now; a household choice per name can follow later), ticking off per phone in localStorage per week, Nora's three UI suggestions from the TASK-72 review, the chips and the pantry sheet, Kopieer, Mijn > Boodschappen and the desktop layout. The data and API are TASK-72; the line key ('n:<name>|<unit>' or 'f:<id>') is stable within a week. The name normalization is shoppingName/pantryKey in worker/db/shopping.ts.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Lines sit under a kind of product in a fixed order (groente en fruit, zuivel en kaas, vlees vis en vega, houdbaar, diepvries, overig), from a client-side word list per normalized name; unknown names go under overig
- [ ] #2 Ticking off a line is kept per phone in localStorage, per week; Kopieer lijst leaves ticked and removed lines out
- [ ] #3 Nora's TASK-72 suggestions are handled: no stale list after a fast week switch, the pantry switch moves every line with the same pantry name, and a chip shows the right state after its line is taken off
- [ ] #4 Chips, the pantry sheet, Kopieer with its toast, Mijn > Boodschappen and the desktop layout follow Jules' design
<!-- AC:END -->
