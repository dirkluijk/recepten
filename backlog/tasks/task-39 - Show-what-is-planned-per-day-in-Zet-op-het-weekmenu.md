---
id: TASK-39
title: Show what is planned per day in Zet op het weekmenu
status: Done
assignee: []
created_date: '2026-12-13T18:20:54Z'
updated_date: '2026-12-13T18:34:17Z'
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

Review: Nora ready (light), no remarks (per Dave · slice 8). Live in version cff3bb90 (sha 07285c4) on 2026-12-13 19:27 (18:27 UTC).

Nora reviewed it on 646c19f (the pre-rebase sha of 02381b1): ready, no remarks.

Follow-up (Jules): switching between Deze week and Volgende week no longer makes the sheet jump. While the other week loads, the sheet shows seven placeholder rows with the day names of that week (from `weekDates`) and a text-high shimmer bar instead of the plan, in the same `.add-menu-day` rows, so rows, sheet height and the switch stay put. Measured in Chromium emulation (Galaxy S9+): switch at y 191, sheet 579px high and rows 45px apart at the same positions while loading and after. A unit test checks seven rows with the right day names while the week loads and after; jsdom cannot measure positions.

Review suggestion, fixed: a week switch now clears the error, so the placeholder rows show again after a failed load or add. Opening the sheet again starts without an error too, because the sheet mounts fresh. A unit test covers both.
<!-- SECTION:NOTES:END -->
