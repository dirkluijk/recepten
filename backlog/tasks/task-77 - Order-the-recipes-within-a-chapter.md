---
id: TASK-77
title: Order the recipes within a chapter
status: Done
assignee: []
created_date: '2026-12-16T19:10:28Z'
updated_date: '2026-12-16T19:30:04Z'
labels:
  - app
dependencies: []
ordinal: 77000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Editors want to put the recipes of a chapter in their own order. Today the book, the chapter lists and the PDF sort by the recipe number from the original book. A position per recipe within its chapter takes over; the number stays as the book's page code.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Migration 0021 adds a position per recipe within its chapter, filled in the current order (number, then title), so nothing moves
- [x] #2 A new recipe, and one that moves to another chapter, comes last in its chapter
- [x] #3 An editor-only endpoint sets the order of one chapter from all its recipe ids, validated, in one batch
- [x] #4 The overview, the chapter lists, the book page and the PDF follow the position
- [x] #5 In Mijn an editor reorders a chapter by dragging, or with up and down buttons for keyboard and touch; light and dark
- [x] #6 Unit, endpoint and e2e tests
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0021 adds recipes.position (NOT NULL, default 0) and fills it per chapter in the order the book showed (number, then title, then id), plus an index on (chapter_id, position). Checked on a read-only copy of the live recipe rows: the order stays the same for all 92 and every chapter gets positions 1..n. A new recipe (editor, import, seed) gets max + 1 in its chapter; a recipe that moves to another chapter gets max + 1 there, as with its number; saving in the same chapter keeps it. The number stays the book's page code. GET /api/recipes sorts by chapter, position, title, and Recipe carries position (left out of version snapshots and imports). PUT /api/edit/chapters/:slug/order { recipes: [ids] } (editors only) checks that the ids are exactly the chapter's recipes, each once (400 otherwise, 404 for an unknown chapter), and sets all positions in one batch; reordering makes no version, as it is not part of the recipe. The overview follows the API order, the book page and with it the PDF sort by position. Mijn > Receptenboek > Volgorde (/beheer/volgorde?hoofdstuk=...) shows one chapter: drag a recipe by its handle (pointer events, also touch, touch-action none) or move it with 'omhoog' and 'omlaag' buttons; a hidden status line says where it went; 'Bewaar volgorde' saves, 'Herstel' undoes, and unsaved changes hold the update prompt. Tests: worker order tests (start order, set, new and moved recipe last, same-chapter save keeps it, refusals, 404, 401), moveItem and the page (buttons, drag, save body), and an e2e that drags with the mouse, checks the overview, and moves back with the keyboard. Checked light and dark at 390px.

Review (Nora): important point fixed: a drag down now places the recipe by the middles of the other rows, leaving the dragged row out, so it no longer lands one place too low (unit test drags within its own row and just past the next). Nit done: the drag handle is pointer only (tabIndex -1); the up and down buttons are the keyboard way.

Follow-up review (Nora): ready. Left as a note: a screen reader still announces the drag handle as a button ('Sleep <titel>'); aria-hidden on it would quiet that.

Follow-up (Vera): the drag handle is aria-hidden as well as out of the tab order, so screen readers skip it; the e2e now also drags a recipe down past the middle of the next row.
<!-- SECTION:NOTES:END -->
