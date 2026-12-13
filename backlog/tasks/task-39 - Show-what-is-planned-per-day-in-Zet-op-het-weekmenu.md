---
id: TASK-39
title: Show what is planned per day in Zet op het weekmenu
status: In Progress
assignee: []
created_date: '2026-12-13T18:20:54Z'
updated_date: '2026-12-13T18:23:11Z'
labels:
  - weekmenu
dependencies: []
ordinal: 38000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In the sheet of 'Zet op het weekmenu' on a recipe page, each day shows what is already planned as a quiet line under the day ('Gyoza', or 'nog niets'), so you see where the recipe fits. Uses the week the sheet already loads (GET /api/menu/weeks/:week, editors only); no new endpoint. Request from Dirk via Vera.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each day in the sheet shows its planned dishes as a quiet line, or 'nog niets'
- [x] #2 A day where nobody is home says so and stays disabled
- [x] #3 No new endpoint; tests cover the lines
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The day chips in the sheet of 'Zet op het weekmenu' are now one row per day: the day and date, and a quiet line with the planned dishes ('Gyoza, Rijst'), 'nog niets' or 'niemand thuis'. Past days and days without anyone home stay disabled. It reads the week the sheet already loads; no new endpoint. Tested in RecipeMenu.test.tsx and in the week menu e2e test.
<!-- SECTION:NOTES:END -->
