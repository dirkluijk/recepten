---
id: TASK-59
title: Book paper keeps its light colours in the dark theme
status: Done
assignee: []
created_date: '2026-12-14T11:17:30Z'
updated_date: '2026-12-14T11:17:30Z'
labels: []
dependencies: []
ordinal: 59000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In the dark theme the white book pages on /boek took the dark theme's token colours: the country, labels, chapter numbers and chapter bands looked pale on the white paper. Found while fixing TASK-43.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every element on a book page has the same colours in the light and the dark theme
- [x] #2 An e2e test compares the computed colours on /boek in both themes
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
.paper pins the light values of the colour and chapter tokens from :root, and the chapter title page carries its own data-color so its chapter colour resolves on the paper. Shadows stay themed, so the paper still sits naturally on the dark page. e2e/book-colors.spec.ts compares colour, background and border colour of every element on the pages in both themes.
<!-- SECTION:NOTES:END -->
