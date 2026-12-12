---
id: TASK-5
title: 'Slice 5: edit recipes'
status: Done
assignee: []
created_date: '2026-12-12T15:57:15Z'
updated_date: '2026-12-12T18:14:26Z'
labels:
  - mvp
dependencies:
  - TASK-4
ordinal: 5000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Create, edit and delete recipes for signed-in editors; chapters and labels are manageable.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Signed-in editors can create, edit and delete a recipe
- [x] #2 The editor supports structured ingredients, ingredient groups, steps, notes, labels, chapter and country
- [x] #3 Chapters and labels can be added, renamed and removed
- [x] #4 Input is validated on the server; invalid input returns a clear error
- [x] #5 Labels get an allows_possible flag in a migration; only Vegan and Alcoholvrij allow 'mogelijk', and the editor shows a three-way toggle (Nee, Ja, Mogelijk) for those and a plain switch for the rest
- [x] #6 Anonymous users get the login sheet when they tap an edit control (design spec) and cannot call write routes
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Write API under /api/edit (worker/db/editing.ts): recipes POST/PUT/DELETE, chapters and labels POST/PUT/DELETE. Bodies are validated with zod schemas in shared/schema.ts (the import's recipe schema moved there); chapter, labels and 'mogelijk' are checked against D1, errors come back as { error } in Dutch with 400, 404 or 409. The slug is made from the title on create and stays the same on edit; a recipe gets the next number in its chapter, also when it moves. Chapters can only be removed when empty; removing a label removes it from recipes; switching off 'mogelijk' is refused while recipes use it. Migration 0006 adds labels.allows_possible (vegan, alcoholvrij). UI: EditorProvider wraps the session; edit controls (Nieuw tab, Nieuw recept, pencil on the recipe) ask to log in with a sheet when needed and are disabled offline. Editor at /nieuw and /recept/:slug/bewerken with groups, structured rows (amount accepts 2-4, ½, 1 1/2), paste as text, steps, tip, tri-state labels for allows_possible labels and switches for the rest, delete with confirmation, and a warning before leaving with unsaved changes. /beheer manages chapters (name, colour) and labels (name, icon from a fixed Lucide set, 'mogelijk'). Not done: reordering rows and steps by drag, photos (slice 6). AC 5 was reworded to match the design spec: edit controls are visible to everyone and lead to the login sheet.
<!-- SECTION:NOTES:END -->
