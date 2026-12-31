---
id: TASK-99
title: Make a linked recipe yourself on the shopping list
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-31T20:00:32Z'
labels:
  - weekmenu
dependencies:
  - TASK-90
  - TASK-72
ordinal: 99000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Vera, 31 Dec (Dirk approved): an ingredient row linked to another recipe (TASK-90) gets a default 'make' or 'buy' (default make), chosen in the editor next to 'Recept: X' ('Zelf maken' / 'Kant-en-klaar') and part of versions, import and export. On the week's shopping list each link can be switched per week (shared, like taking a line off). Make: the linked row is replaced by the ingredients of the linked recipe, one batch, summed with the rest, with the source 'voor <titel>' and the original dish. Buy: the row stays one line. Not recursive: links inside the linked recipe are not expanded further (they count as one line each). Decision on double counting: when the linked recipe is itself planned that week, a 'make' link is not expanded again and the row is left out (its own dish already brings the ingredients, as before); a 'buy' link stays one line, since then it is bought for this dish. Pantry, categories and Picnic choices work on expanded lines like on any line. Jules builds the switch on the line and the editor choice.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Ingredients that link to a recipe store make or buy (default make); the editor, versions, import and export carry it; migration
- [ ] #2 On the shopping list a make link is replaced by the linked recipe's ingredients, one batch, summed with the rest, with the source showing which recipe they are for and the dish; a buy link stays one line
- [ ] #3 Each link can be switched between make and buy for one week, shared between editors, back to the recipe's default as well
- [ ] #4 No recursion and no double counting: links inside the linked recipe are not expanded; a make link to a recipe that is planned itself that week is left out
- [ ] #5 Pantry, categories, Picnic choices and the cart work on expanded lines like on other lines
- [ ] #6 Tests and a changelog line
<!-- AC:END -->
