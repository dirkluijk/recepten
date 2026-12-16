---
id: TASK-78
title: Surprise me dice in Inspiratie
status: Done
assignee: []
created_date: '2026-12-16T19:20:40Z'
labels:
  - ui
  - weekmenu
dependencies: []
ordinal: 78000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A "Verras me" card at the top of Inspiratie rolls a dice and lands on something to cook: a recipe from the book, an idea or an easy dish. The result opens in a sheet with "Zet op het weekmenu" first, "Bekijk recept" for a recipe and "Nog eens". Ideas with a link get "Open link" instead of "Bekijk recept".
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The card is only in Inspiratie, on phone and desktop, in light and dark
- [x] #2 Recipes planned this or next week and recipes eaten in the last 3 weeks do not take part; never eaten recipes weigh double
- [x] #3 Ideas and easy dishes take part unless they are planned
- [x] #4 The dice rolls for 0.7 s; with reduced motion there is no roll and the result shows at once
- [x] #5 The sheet offers Zet op het weekmenu (primary), Bekijk recept only for a recipe, and Nog eens without closing; the last 3 picks are not repeated
- [x] #6 Zet op het weekmenu uses the existing day sheet and opens the week with the dish on it
- [x] #7 Unit tests for selection and weighting, e2e including reduced motion
- [x] #8 Changelog line on 16 Dec
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Selection lives in src/menu/surprise.ts. Eaten dates come from the last eaten endpoint, planned recipes from this and next week. Easy dishes have no eaten history, so only planning keeps them out. No server changes.
<!-- SECTION:NOTES:END -->
