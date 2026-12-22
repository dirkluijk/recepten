---
id: TASK-90
title: Link an ingredient to another recipe
status: Done
assignee:
  - '@dave'
created_date: '2026-12-22T16:22:15Z'
updated_date: '2026-12-22T17:43:17Z'
labels:
  - app
dependencies: []
ordinal: 90000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
An ingredient row can link to another recipe in the book, such as a sauce or a dough that has its own recipe (Dirk's example: Okonomiyaki-saus in the okonomiyaki recipe). The ingredient name becomes a link on the recipe page and in cook mode. First a read-only report of candidate rows in the live data (ingredient-recipe-links.md in the mission home), then the build, then applying the approved links through the same db functions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Migration 0027 adds an optional link per ingredient row to a recipe: ON DELETE SET NULL with the target's slug kept, relinked by slug on import (pattern of TASK-46/81/86); a recipe cannot link to itself
- [x] #2 The editor offers 'Koppel aan recept' per ingredient, with search by title, and a way to take the link off; only editors can save it, behind the existing session and origin checks
- [x] #3 On the recipe page and in cook mode the ingredient name links to that recipe; the PDF shows a small reference where that is simple
- [x] #4 A change of a link saves a version like any other edit; import and export files carry the link
- [x] #5 A read-only report of candidate rows in the live data lists recipe, ingredient row, target recipe and certainty
- [x] #6 Approved links are applied to existing recipes through the same db functions, with a version and a reason, after Dirk agrees
- [x] #7 Tests first; changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Part 1 (report, read-only): ingredient-recipe-links.md in the mission home; 2 rows with high certainty, 1 low one not to link, 3 recipes that name a sauce of the book only in the steps or tip. Part 2 (Dave): migration 0027 adds ingredients.recipe_id (ON DELETE SET NULL) and recipe_slug. Ingredient gets an optional recipe (the target's slug), in RecipeInput, the editor body, versions and import files (docs/data-model.md); it is only in the output while the target exists, so the recipe page never links to a missing recipe. insertRecipe relinks rows of other recipes that kept the new recipe's slug (import of a deleted or later recipe, a new recipe with that slug), never the recipe's own rows; a link to the recipe itself is refused on save (400) and in the import schema, and never stored for a new recipe that happens to get the linked slug. A link to an unknown slug is kept unlinked rather than refused (as for comments and ideas), so restoring an old version never fails on it. Editor: per row 'Koppel aan recept' with a search on title (accents and dashes ignored, own recipe left out) and 'Haal de koppeling weg'. Recipe page: the name is a link; cook mode: a book icon link next to the tick (a link cannot sit inside the tick button); print and PDF: 'zie <hoofdstuk>·<nummer>' after the row. A change of a link is part of the save, so it makes a version like any edit. Known edge: while a target recipe is deleted, the editor shows the row without the link and a save drops the kept slug.

Review round 1 (Nora): fixed the single recipe PDF cache key, which now includes the chapter and number of the linked recipes, so 'zie 3·1' follows a move. Not fixed, noted: a save while the target is deleted drops the kept slug (known edge above, AC1 holds until the next edit); the editor test 'links an ingredient to another recipe by its title, and takes the link off again' does not take the link off (the next test does), so its name says too much.

Part 3, Dirk's decision on the report (via Vera, 22 Dec): link the two rows of high certainty; not the low one; for the three recipes that name a sauce only in their tip, add an ingredient row without amount in the fitting group and link it. All through the db functions with a version and reason, approach reviewed by Nora first, applied after part 2 is live. Approach and dry run: part-3-approach.md in the mission home.

Round 2 (Vera asked to take the suggestion and nit along): the API now also returns the kept slug while the target recipe is gone (coalesce of the live slug and recipe_slug), so an editor save keeps it and the earlier known edge is gone; the recipe page, cook mode and print show such a row as plain text, the editor as 'niet meer in het boek'. The editor test name now says what it checks (search by title, never the recipe itself).

Part 3 applied on 22 Dec at 18:42 (17:42 UTC) with the reviewed script (Nora ready), after a remote --check that listed exactly the five planned changes: Okonomiyaki and Loaded fries halloumi got their existing sauce row linked; Gyros met tomatenrijst, Chili and Rajma Masala got a row without amount (note 'om erbij te serveren') linked to Tzatziki, Guacamole and Raita. Each recipe got one edit version by 'Dave (agent)' with a plain reason ('Gekoppeld aan recept <titel>', 'Ingrediënt <titel> toegevoegd en gekoppeld'), plus a baseline where there was no history yet. Rajma Masala kept its 3 step links. A second --check skipped all five. Palak Paneer not touched.
<!-- SECTION:NOTES:END -->
