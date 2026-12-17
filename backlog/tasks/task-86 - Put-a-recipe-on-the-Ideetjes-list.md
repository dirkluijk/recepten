---
id: TASK-86
title: Put a recipe on the Ideetjes list
status: Done
assignee:
  - '@dave'
created_date: '2026-12-17T08:23:02Z'
updated_date: '2026-12-17T10:03:43Z'
labels:
  - weekmenu
dependencies: []
ordinal: 86000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A recipe that looks nice for soon can go on the Ideetjes list from the recipe page, next to 'Zet op het weekmenu', to plan later. Such an idea links to the recipe, shows in Ideetjes and in Blader (TASK-85). Concept together with TASK-85. Open question: once the recipe is planned, does the idea leave the list or get ticked?
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The recipe page offers 'Op ideetjes' (or similar) next to 'Zet op het weekmenu' for editors; a recipe already on the list says so
- [x] #2 The idea links to the recipe and shows its title (and photo where ideas show one) in Ideetjes and in Blader
- [x] #3 Planning the idea puts the recipe itself on the day, with its link
- [x] #4 What happens after planning (removed or ticked) is decided with Dirk in the concept and then built
- [x] #5 Editor-only, behind the same origin check as the other /api/menu writes, with tests
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built (Dave, design C in blader-design.md, all first options). Migration 0025 adds menu_ideas.recipe_id (ON DELETE SET NULL) and recipe_slug: a deleted recipe's idea waits out of sight and the import relinks it by slug, next to versions and comments (TASK-46/81 pattern). POST /api/menu/recipes/:slug/idea adds the recipe as an idea (201), or returns the idea already on the list (200); the insert checks that itself, so two taps make one idea. DELETE on the same path takes it off. GET /api/menu/recipes/:slug gives idea (id or null) for the button state. Both writes sit behind the /api/menu editor and origin checks. GET /api/menu/ideas gives each idea a recipe (slug, title, chapter name, moment, photoKey) or null; a recipe idea's text is the recipe's current title. 'On the list' is the same rule as everywhere: an easy dish always, an idea until a day before today had it (decision 2: stays with its planned chip until eaten, then leaves). Recipe page: 'Voor later' next to 'Zet op het weekmenu', a toggle that reads 'In ideetjes' (filled star, aria-pressed) and offers Ongedaan maken in the toast; a failed save shows the error and leaves the button as it was. Ideetjes: a recipe idea shows a book icon and 'Recept · <hoofdstuk>' and opens the recipe; it has no edit sheet, so it comes off the list from the recipe page or once eaten. src/menu/ideaDish.ts makes the dish for a day: a recipe idea goes on as the recipe itself with its idea as source (AC3); Verras me and the day sheet's picker use it, Jules uses it in Plan (TASK-85). Verras me rolls a recipe idea for the moment of its chapter and the book does not offer that recipe a second time; the picker does the same. Tests: worker (add, twice, remove, moment, plan and eat, delete and reimport, 404, origin, 401), RecipeMenu, InspirationPage, DishPicker, surprise, ideaDish, and an e2e from the recipe page to Ideetjes and back.

Full review (Nora) on 13f6c53..315ec1e: not ready, one belangrijk: 'Zet op het weekmenu' on the recipe page added a plain recipe dish, so a recipe on Ideetjes never got its planned chip and never left the list. Fixed: addRecipeToDay links the recipe's open idea (source and idea_id), with the phone's date in x-today; test 'counts Zet op het weekmenu on the recipe page as planning the idea'. Suggestions, not done: in the dish picker a recipe on Ideetjes is no longer found by ingredient (the book's copy is filtered out and the idea only matches its title); AC2 names Blader, which comes with TASK-85, so showing recipe ideas there depends on that task (MenuIdea.recipe and ideaDish are ready for it). Nit, not fixed: undoing a removal leaves the toast 'Van ideetjes gehaald' with its undo action in view.

Follow-up (Vera, after live): AC2 is open again, it depends on TASK-85: Ideetjes shows the recipe's title and links to it, but Blader is TASK-85's (MenuIdea.recipe and ideaDish are ready for it). The dish picker finds a recipe on Ideetjes by an ingredient again, still once and as the idea. Undoing 'Van ideetjes gehaald' closes the toast, as undoing an add already did.

AC2 done: Blader (TASK-85, 8c39c4b) shows recipe ideas with the recipe, the book icon and 'Ideetje · Recept', so the dependency on TASK-85 is gone (Vera).

Follow-up (Jules): a recipe for later has no sheet, so its row in Ideetjes gets a remove button (X) after the pin. The row leaves at once with a toast "Van de lijst gehaald · Ongedaan maken"; the DELETE goes out after 4 s or when the page closes, as with an emptied freezer item. Below 480 px the buttons of such a row sit on a second line so the recipe name keeps the first. Unit tests for undo and the delayed removal, e2e at 360 light and 1280 dark.
<!-- SECTION:NOTES:END -->
