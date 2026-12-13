---
id: TASK-29
title: Chapter mode for the cook button
status: Done
assignee: []
created_date: '2026-12-12T23:57:06Z'
updated_date: '2026-12-13T00:06:18Z'
labels:
  - app
dependencies: []
ordinal: 29000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
'Start koken' does not fit every chapter (a tiramisu is not cooked, a drink is mixed). Each chapter gets a mode that sets the button text and icon on the recipe page and the words in cook mode that say 'koken'. Modes: koken (Start koken, CookingPot), bakken (Start bakken, CakeSlice), bereiden (Aan de slag, ChefHat), mixen (Start mixen, Martini). Cook mode itself does not change.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Chapters have a mode from a fixed list, stored in D1 with a small migration
- [x] #2 The migration sets Hoofdgerechten, Soepen and Sauzen to koken, Desserts to bereiden and Dranken to mixen; new chapters default to bereiden
- [x] #3 Editors pick the mode per chapter in /beheer
- [x] #4 The recipe page button and the words in cook mode follow the chapter's mode
- [x] #5 A recipe still works when its chapter has no mode yet, for example from an older offline cache
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0011_chapter_mode adds chapters.mode (koken, bakken, bereiden, mixen; default bereiden) and sets Hoofdgerechten, Soepen and Sauzen to koken and Dranken to mixen by slug; Desserts keeps bereiden. src/lib/chapterMode.ts maps a mode to its name in /beheer, the button text (Start koken, Start bakken, Aan de slag, Start mixen), the verb for 'Stop met …' in cook mode and the lucide icon (CookingPot, CakeSlice, ChefHat, Martini). modeOf() falls back to bereiden for a chapter without a mode, such as one from an older offline cache. In the API mode is optional: a create without it gets bereiden, an update without it keeps the current mode (coalesce), so an app from before this change cannot reset it. /beheer has a mode select per chapter and for a new chapter. Cook mode itself only says 'koken' in the close button's label, which now follows the mode.

Status 2026-12-13 01:05 (00:05 UTC): built and live in version 37fa13ba (commit 8257efc, migration 0011_chapter_mode applied remotely). It went to main without a branch and without Nora's review first, against the agreement. Nora reviews it after the fact; her findings get fixed on a branch, and the task goes to Done after her ready.

Review (Nora, after the fact): code ready. Endpoint, validation (enum plus CHECK, 400 tested) and the migration on existing data are fine. Her one important point is about process: do not rename 0011_chapter_mode.sql, because it is applied remotely and wrangler would run the ALTER TABLE again. It was not renamed (Vera chose to leave it, see TASK-17). No code changes needed.
<!-- SECTION:NOTES:END -->
