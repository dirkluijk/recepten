---
id: TASK-81
title: Comments on recipes for editors
status: Done
assignee: []
created_date: '2026-12-16T21:18:10Z'
updated_date: '2026-12-16T21:30:14Z'
labels:
  - app
dependencies: []
ordinal: 81000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Editors keep a small log per recipe: when they ate it, an optional reaction from a fixed set and a short text. Tonight only private comments for editors; public comments and their public view follow later.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Migration 0023 adds recipe_comments (recipe, author user id, eaten_on date, reaction from a fixed set or none, text, visibility private or public with private as default, created and updated)
- [x] #2 Editor-only endpoints list the comments of a recipe, add one, and edit or delete one's own (403 for another's); the API only takes private for now
- [x] #3 The public recipe API returns no comments
- [x] #4 The recipe page shows editors an 'Opmerkingen' log (date, first name, reaction, text) and a form (date defaults to today, optional reaction, text), light and dark, phone and desktop
- [x] #5 Endpoint tests including 401, 403 and an anonymous view, unit tests and one e2e
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-16 evening. Migration 0023 adds recipe_comments (recipe_id cascading with the recipe, author = Better Auth user id, eaten_on checked as a date, reaction NULL or one of 😋 👍 🤔, text, visibility private|public default private, created_at, updated_at) with an index on (recipe_id, eaten_on). Endpoints under /api/edit, so editors only (401 otherwise, writes from the app's origin): GET /recipes/:slug/comments (newest meal first, author as the first name of the household like the week menu, mine true for one's own, no-store), POST /recipes/:slug/comments (201), PUT and DELETE /comments/:id for the author only (403 for another editor's, 404 when gone). The body takes eatenOn (ISO date), reaction (one of three or null) and text (1 to 2000 after trim); visibility only accepts private for now. The public recipe API reads no comments. The recipe page shows editors an 'Opmerkingen' section under the steps: the log with reaction, date and first name, a delete button with confirmation on one's own, and a form with 'Gegeten op' (today, not later), three reaction chips and a text field. It hides itself when the session is gone (401), like the week menu block. Checked light and dark at 390 and 1280. Tests: worker (add and list with names, author-only edit and delete, refusals incl. public, 404, 401 and anonymous recipe responses), the component (log, add, anonymous) and one e2e (add, a visitor sees nothing, delete).

Review (Nora): important point fixed: the form keeps the text and reaction when saving fails (400, 401 or network), with a unit test. Suggestion, to check with Dirk: comments cascade with their recipe, so deleting a recipe or a db:import (which recreates the imported recipes) removes them, unlike the version history, which keeps its rows (SET NULL plus slug) and relinks them after an import.

Comments outlive their recipe row (Vera, pattern of TASK-46): recipe_id is nullable with ON DELETE SET NULL and each comment keeps the recipe's slug; deleting a recipe leaves its comments unlinked and out of sight, and an import that brings the recipe back links them again by slug (in the same statements that relink the versions). Tests: a deleted recipe's comment stays with recipe_id null, and a re-imported recipe gets its comment back.

Light review of the relink (Nora): ready; nit noted: one JSDoc line in import.ts got long.
<!-- SECTION:NOTES:END -->
