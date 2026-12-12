---
id: TASK-24
title: Fix the spacing of a recipe dish in the week menu on desktop
status: To Do
assignee: []
created_date: '2026-12-12T22:25:41Z'
updated_date: '2026-12-12T23:44:16Z'
labels:
  - bug
dependencies: []
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On desktop, a day whose dish links to a book recipe (seen with Palak Paneer on Wednesday) renders the dish far too large: the title is offset to the right in the serif heading style, with a big empty area below it, as if a recipe card or photo placeholder style leaks into the menu row. Free-text dishes look fine. Reported by Dirk with a screenshot on 2026-12-12.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A recipe dish in the week menu has the same row height and alignment as a free-text dish on desktop
- [x] #2 Mobile layout is unchanged
- [x] #3 A visual or e2e check covers a recipe dish on a desktop viewport
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause: the recipe page's article had the class 'recipe', and the menu marks a recipe dish with the modifier 'recipe' (.menu-dish.recipe, .dish-title.recipe). On desktop (min-width 1080px) the page rule turned that dish into a 420px grid with page padding. The page class is now 'recipe-layout'; MenuPage is untouched. On mobile the old rule only set flex-direction column on a single-text element, so nothing changes there. The week menu e2e (desktop Chrome) adds a free-text dish next to a recipe dish and checks that both line up with the same height, in the edit sheet and in the menu row; it failed with a 92px difference before the fix.
<!-- SECTION:NOTES:END -->
