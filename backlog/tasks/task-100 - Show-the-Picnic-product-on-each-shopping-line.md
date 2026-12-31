---
id: TASK-100
title: Show the Picnic product on each shopping line
status: Done
assignee:
  - '@jules'
created_date: '2026-12-31T20:54:18Z'
labels:
  - weekmenu
  - ui
dependencies:
  - TASK-96
ordinal: 100000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dirk's dogfood wish: while Picnic is linked, each line of the shopping list shows its chosen Picnic product on the right, or a clear 'Kies product' when it has none. A bar on top counts the lines without a product and walks through them one by one, and 'Naar Picnic' asks for those first, before the proposal.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Only when Picnic is linked, a line shows its product (name, pack) on the right, or 'Kies product' that opens the chooser for that line
- [x] #2 Lines of the fixed stock, lines taken off and lines ticked off on this phone get neither and are not counted
- [x] #3 A bar 'N regels zonder product' with 'Kies nu' walks the chooser through them one by one, with 'N van M' and 'Overslaan', and closes after the last
- [x] #4 'Naar Picnic' first walks through the lines without a product, then opens the proposal
- [x] #5 Phone and desktop, light and dark; unit tests; changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
UI-only. ShoppingView works out the lines without a product from picnic.choiceFor (the line's product or a choice made on the page). The chooser (ProductSheet) takes an optional step with its place and 'Overslaan'; a choice moves on to the next line, closing the sheet with the backdrop or Escape stops the walk. Fixed groceries can get a product from their 'Kies product' too. Tests in ShoppingMissing.test.tsx; the proposal tests give their lines a product so 'Naar Picnic' goes straight to the proposal.
<!-- SECTION:NOTES:END -->
