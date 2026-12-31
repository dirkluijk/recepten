---
id: TASK-93
title: 'Shopping list UI: grouped per kind of product, ticked per phone'
status: To Do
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
- [ ] #1 Lines sit under a kind of product in a fixed order (Groente en fruit; Zuivel, kaas en eieren; Vlees, vis en vega; Houdbaar; Diepvries; Overig), from the category key per line (TASK-94), and an editor changes it in the 'Meer over' sheet
- [ ] #2 Ticking off a line is kept per phone in localStorage, per week; Kopieer lijst leaves ticked and removed lines out
- [ ] #3 Nora's TASK-72 suggestions are handled: no stale list after a fast week switch, the pantry switch moves every line with the same pantry name, and a chip shows the right state after its line is taken off
- [ ] #4 Chips, the pantry sheet, Kopieer with its toast, Mijn > Boodschappen and the desktop layout follow Jules' design
<!-- AC:END -->
