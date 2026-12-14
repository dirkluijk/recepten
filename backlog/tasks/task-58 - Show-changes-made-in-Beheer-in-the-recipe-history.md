---
id: TASK-58
title: Show changes made in Beheer in the recipe history
status: Done
assignee: []
created_date: '2026-12-14T11:30:59Z'
updated_date: '2026-12-14T12:14:20Z'
labels:
  - editing
dependencies: []
ordinal: 60000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Renaming a unit (it changes the unit in every ingredient) or deleting a label (it leaves the recipes that had it) changes recipes without a version, so in the history it looks like the next editor's change (TASK-46). Decision (Vera, option a): in the same batch as the Beheer action, save a version for every recipe it changes, with the editor from the session and a short reason, for example 'Via Beheer: eenheid el heet nu eetlepel'. The history shows the reason instead of 'Aangepast'. A recipe without history first gets its baseline, as with an edit.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Renaming a unit saves, in the same batch, a version with a reason for every recipe that uses it
- [x] #2 Deleting a label saves, in the same batch, a version with a reason for every recipe that had it
- [x] #3 A recipe without history first gets a baseline of its state before the Beheer action
- [x] #4 The history shows the reason as the title of that version, with the changes
- [x] #5 A migration adds the reason column; tests cover both actions and the screen
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0019 adds recipe_versions.reason. Renaming a unit (only when the name changes) and deleting a label now save, in the batch of that change, per affected recipe: a baseline of the state before (only when the recipe has no history yet, with the NOT EXISTS guard) and an 'edit' version of the result with the editor from the session and the reason ('Via Beheer: eenheid el heet nu eetlepel', 'Via Beheer: label Vegan verwijderd'). The snapshot of the result is the state before with the unit renamed or the label taken off (versions.beheerStatements). GET …/versions returns the reason; the history shows it as the title of that version instead of 'Aangepast', with the changes below. Other Beheer actions do not change a snapshot (renaming a label or chapter keeps its slug; a used unit or a non-empty chapter cannot be deleted).

After Nora's review (blocker): beheerStatements read every affected recipe with getRecipe (two D1 queries each), which would pass the 50 queries per request of Workers Free when a label is on half the book. It now reads all recipes in one batch (listRecipes) and filters; deleting a label or renaming a unit is a fixed number of queries (about five), however many recipes it touches. The test environment does not enforce the limit, so no test checks the count. Open (suggestion): the snapshot is read before the batch, so an edit of the same recipe landing in between makes the Beheer version the newest with older content; unlikely.

Nora's re-review: ready. Not measured: whether reading the whole book (listRecipes, 91 recipes) for a Beheer change stays within the 10 ms CPU of Workers Free.

Query count is now tested: with 60 recipes, deleting a label costs at most 6 D1 calls and renaming a unit at most 7, counted with a proxy around the database (first, all, run, raw and batch each count as one). With the earlier getRecipe-per-recipe version both tests fail.
<!-- SECTION:NOTES:END -->
