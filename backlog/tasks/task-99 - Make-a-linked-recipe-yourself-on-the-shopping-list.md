---
id: TASK-99
title: Make a linked recipe yourself on the shopping list
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T20:00:32Z'
updated_date: '2026-12-31T20:17:04Z'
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
- [x] #1 Ingredients that link to a recipe store make or buy (default make); the editor, versions, import and export carry it; migration
- [x] #2 On the shopping list a make link is replaced by the linked recipe's ingredients, one batch, summed with the rest, with the source showing which recipe they are for and the dish; a buy link stays one line
- [x] #3 Each linked recipe of a dish can be switched between make and buy for one week (one switch per linked recipe per dish), shared between editors, back to the recipe's default as well
- [x] #4 No recursion and no double counting: links inside the linked recipe are not expanded; a make link to a recipe that is planned itself that week is left out
- [x] #5 Pantry, categories, Picnic choices and the cart work on expanded lines like on other lines
- [x] #6 Tests and a changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave), data and API; Jules builds the switch on the line and the editor choice. Migration 0033: ingredients.recipe_mode ('make' default, or 'buy') and shopping_marks.mode. Ingredient.recipeMode is in the API only as 'buy' (and only with recipe), so existing data and tests stay as they were; the editor draft keeps it, versions, import and export carry it (docs/data-model.md). Shopping list (worker/db/shopping.ts): per planned dish, a row linking to an existing recipe is a ShoppingLink with key 'r:<dish>:<linked recipe>', mode (the week's switch or else the row's standard) and standard. Buy: the row is one line with that link. Make: when the linked recipe is planned itself that week the row is left out (its dish brings the ingredients, as before); otherwise one batch of its ingredients, summed with the rest, with source { dish, via: linked recipe }, each carrying the link; links inside the linked recipe stay rows (no recursion). A link to a recipe that is gone is a plain row. PUT /api/menu/shopping/:week/marks { key: 'r:...', mode: 'make' | 'buy' | null } switches it for the week (null back to the standard; only for 'r:' keys). ShoppingLine gets links (empty for most lines); ShoppingSource gets an optional via. Changelog line at 21:05.

Review round 1 (Nora · picnic), belangrijk fixed: a link is now one row: key 'r:<dish>:<linked recipe>:<n>', n counting the rows of that dish that link to that recipe in recipe order (stable while the rows keep their order; reordering them can move a week's switch to the other row). Each row has its own make/buy for the week. A linked recipe is made once per planned dish however many of its rows make it (one batch); its lines carry every make link; a bought row stays its own line. Test with two rows of one dish to the same recipe.

Vera's decision after round 1 (replaces the per-row key of caca14a): per dish a linked recipe is expanded at most once, also when several rows link to it; those rows share one week switch with key 'r:<dish>:<linked recipe>'; its standard is make when at least one of the rows makes it, else buy; the week can override it. Make: one batch with that link on its lines and none of the rows as a line; buy: each row its own line with that link. AC #3 now says one switch per linked recipe per dish. Test: two rows to the same recipe, one make and one buy, give one batch, and with the week on buy both rows.

Test added on Vera's request: the week's switch stays with the linked recipe when its rows are reordered or one of them is removed.

Review rounds 2 and 3 (Nora · picnic): ready on 4bfda36 and 44eaad3. Live 31 Dec 21:16 (20:16 UTC) as 4bfda36 (run 53031037680, migration 0033_linked_recipe_mode applied). The run of 44eaad3 (a test only) was cancelled by CI; this push takes it along. Jules builds the editor choice and the switch on the line.

UI (Jules): the editor shows 'Zelf maken' / 'Kant-en-klaar' under 'Recept: X' (sends recipeMode 'buy', leaves it out for make). On the shopping list a source with via reads 'voor Tzatziki'; the line sheet has a switch '<recipe> zelf maken' per link, one per linked recipe in a dish (with the dish in brackets when a line has links from more dishes), which sends the week's mark with mode, or null when it is back to the recipe's standard, and then reads the list again.
<!-- SECTION:NOTES:END -->
