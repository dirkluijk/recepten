---
id: TASK-46
title: Recipe version history
status: Done
assignee: []
created_date: '2026-12-13T21:12:43Z'
updated_date: '2026-12-14T11:22:35Z'
labels:
  - shaping
  - editing
dependencies: []
ordinal: 44000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Keep a version history for each recipe: every edit saves the previous state. Editors can see the history of a recipe, review what changed per version (a diff), and probably restore an older version. Idea from Dirk (13 Dec 2026); not shaped yet, no implementation started.

Open questions for shaping: what to store (full snapshot or diff), who and when per version, restore yes or no, retention, whether photos are included, read access for non-editors.

Touches: a D1 migration (the next number after the latest), editor-only worker endpoints and the UI; needs Nora's review before main. Edits made before the history exists can only be recovered through D1 Time Travel.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every save keeps a full JSON snapshot with the time and the editor; the first edit of an existing recipe first keeps its current state as a baseline
- [x] #2 Import and seed create no versions; the history of an imported recipe starts at its first edit
- [x] #3 A snapshot keeps the photo only as a reference
- [x] #4 Editors see the versions of a recipe (time, who) and per version what changed, in plain words, mobile first, light and dark
- [x] #5 Restoring a version asks for confirmation and saves a new version
- [x] #6 Only editors can read or use the history; nothing of it reaches the public routes
- [x] #7 All versions are kept, without retention
- [x] #8 Deleting a recipe keeps its versions (recipe_id becomes null, the slug stays); importing a recipe with the same slug again links them to the new recipe and adds the imported state as a version ('Bijgewerkt buiten de app'); documented in docs/development.md
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Decisions (Dirk, 14 Dec 2026): (1) every save keeps a full snapshot of the recipe (JSON); the diff is made when it is shown. (2) Restoring is allowed and saves a new version itself. (3) Photos: only the reference to the photo is in the snapshot; replaced or removed photos do not come back. (4) Only editors see and use the history. (5) Everything is kept, no retention. Per version: the time and which editor (from the session). The state before the first change is kept too: the first edit of an existing recipe first saves its current state as a baseline.

Slices, each to main after Nora's review: A) migration 0017, a snapshot on every save, a deliberate choice for import and seed; B) a history screen for editors on a recipe: the versions (time, who) and per version what changed (title, ingredients, steps, other fields) in plain words, mobile first, light and dark; C) restore with a confirmation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice A: migration 0017 adds recipe_versions (recipe_id, slug, kind baseline/create/edit/restore, snapshot JSON in the shape of RecipeInput with photoKey, created_at, created_by). createRecipe and updateRecipe write their version in the same batch as the save, so a save never lands without it: the snapshot is built from the saved body in the shape getRecipe returns (labels in label order) and the number and photo key come from the recipe row via json_set. A recipe without versions first gets a 'baseline' of its current state in that batch. The editor comes from the session. A refused edit saves nothing. Import and seed (insertRecipe) save no versions on purpose: the history of an imported recipe starts at its first edit. Photo changes (upload, AI photo, remove) are not versions; the photo key is in the next saved snapshot. Everything is kept: deleting a recipe, or overwriting it with db:import:remote, leaves its versions with recipe_id null and the slug (documented in docs/development.md). Nothing of the history is in the public routes; the read endpoint comes with slice B under /api/edit.
Open from Nora's review (suggestion): renaming a unit or deleting a label changes recipes without a version; in slice B that would look like a change by the next editor who saves that recipe.

Open from Nora's re-review (suggestion): baselineFor checks for versions before the batch, so two editors making the very first edit of a recipe at the same time can save two baselines; a NOT EXISTS guard in the baseline insert would prevent that.

Slice B: GET /api/edit/recipes/:slug/versions (editor session and host check of /api/edit, cache-control private, no-store) returns the versions newest first with the editor's name as on the week menu (account name, else the part before the @; the full e-mail only for someone who is no longer an editor; null for a baseline), 404 for an unknown recipe. /recept/:slug/geschiedenis (editors; visitors get the login prompt and nothing is loaded) lists them with kind, Dutch time and name, and per version the changes against the version before it in plain words (src/history/diff.ts: title, chapter, country, servings, labels, ingredients that came and went, changed/added/removed steps, tip, photo). A 'Geschiedenis' link on the recipe page shows for editors only. Checked at 390px in light and dark.

Follow-up on Nora's review of slice B (fixed): steps are compared with a longest-common-subsequence diff, so an inserted or removed step does not mark the rest, and a changed step shows the old and the new text; ingredients are compared and shown with their exact amounts; the change lines have index keys. The baseline insert has a NOT EXISTS guard, so two first edits at the same time save one baseline. Locally the two WebKit scroll tests (iphone project) time out, also on origin/main; not related to this slice.

Slice C: POST /api/edit/recipes/:slug/versions/:id/restore (editor session, Origin and host checks of /api/edit) puts a version back through updateRecipe with kind 'restore', in the same batch as its new version, so the state before the restore stays in the history. The photo is not restored: the recipe keeps its current photo. A version of another recipe, or one that does not exist, gives 404; a version that no longer fits gives 400: a chapter, label or unit that is gone gives the message of the normal save check (for example 'Onbekend hoofdstuk: …'), a snapshot that fails the schema gives 'Deze versie past niet meer bij het receptenboek en kan niet terug.' On the history screen every version except the newest has 'Zet deze versie terug'; a confirmation says the current version stays and the photo does not come back; afterwards the list and the book reload and a toast says 'Teruggezet'.

From Nora's review of slice C: the restore buttons are disabled while a restore runs, so a second tap cannot save an extra version (fixed afterwards, with a test).

Follow-up after Dirk's decision on deleted recipes: no cascade (already since slice A: recipe_id ON DELETE SET NULL, slug in the row). importStatements now relinks the versions of a re-imported slug to the new row and, for a recipe that has a history, adds the imported state as a 'baseline' version (once, also when the same import runs twice); the history screen shows a baseline that is not the oldest as 'Bijgewerkt buiten de app' with its changes. A new recipe made in the app with the slug of a deleted one does not get the old history: only the import relinks.

Tests for the re-import follow-up ran green locally (worker import and history tests, the history page tests, prepush). Open from Nora's review (suggestion): the import's baseline check compares the JSON as text, so an imported state equal in content to the last app version but written differently (json_set against JSON.stringify) adds one extra 'Bijgewerkt buiten de app' with 'Geen zichtbare wijziging'; harmless.
- The history screen wraps such a 400 in plain words: 'Deze versie kan niet terug: hij past niet meer bij het receptenboek (Onbekend hoofdstuk: …).'
<!-- SECTION:NOTES:END -->
