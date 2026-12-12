---
id: TASK-23
title: Link from a recipe to its chapter
status: To Do
assignee: []
created_date: '2026-12-12T22:01:05Z'
updated_date: '2026-12-12T23:51:25Z'
labels: []
dependencies: []
ordinal: 23000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On the recipe page the chapter (for example Soepen) is plain text. Make it a link to the overview filtered or scrolled to that chapter, so you can browse related recipes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The chapter name on the recipe page links to the overview showing that chapter
- [x] #2 Back navigation and the existing back button keep working
- [x] #3 Works offline and in the installed PWA
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The chapter in the recipe page's kicker is a link to /?hoofdstuk=<slug>, the overview's existing chapter filter, so it is a plain in-app navigation that works offline and in the PWA. The round back button still goes to /, and browser back from the chapter returns to the recipe. Unit test in RecipePage.test.tsx; the offline e2e follows the link without a network, goes back and then uses the back button.
<!-- SECTION:NOTES:END -->
