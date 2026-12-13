---
id: TASK-45
title: Week menu shows day rows while a week loads
status: Done
assignee: []
created_date: '2026-12-13T21:05:08Z'
updated_date: '2026-12-13T21:23:45Z'
labels:
  - weekmenu
dependencies: []
ordinal: 43000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On the Weekmenu page, while a week loads (the first load and when switching between Deze week and Volgende week), show one placeholder row per day with the day name and date and a text-high bar, the same height as a loaded row, like the sheet of 'Zet op het weekmenu' (9898c65, c9beb2a). The day rows stay in place instead of a generic list skeleton. Client only.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 While a week loads the page shows seven placeholder rows with the day and date of that week
- [x] #2 Switching weeks shows the placeholder rows of the new week
- [x] #3 No server or API change; tests cover the first load and the week switch
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
While a week loads, the Weekmenu page shows WeekSkeleton: one row per day with the day name and date, a text-high bar like the 'Zet op het weekmenu' sheet and an empty edit-button slot, so a row is as tall as a loaded empty day. Also while the session is still checked (this week). The day themes are the same every week, so when switching weeks the rows already show the themes of the last loaded week. Left as is: the Plan deze week / Plan volgende week bar only appears once the week has loaded and pushes the rows down by its height; it depends on the loaded week.

Follow-up the same evening: the Plan deze week / Plan volgende week bar now sits below the day rows instead of above them. It depends on the loaded week (and from Wednesday on next week, which loads after it), so above the rows it pushed them down once it appeared, and reserving room for it would leave a gap or a jump up when it does not appear. Below the rows nothing moves in either case. Trade-off: on a phone the bar is now under the week, not at the top (Jules' spec had it above); it stays visible after a short scroll. A unit test checks that the day rows come right after the week switch, while loading and after the bar appears.

Measured (e2e 'the day rows keep their place…', service worker blocked, week requests delayed 700 ms, 412x900): top/height of the seven rows while loading and after loading are equal, on the first load and when switching weeks (230/69, 305/72, 383/72, 461/72, 539/69, 614/69, 689/73), and the plan bar sits below the last row. For that, the page while the session is checked now has the same week label and switch, the rows have a text-high line (a zero-width space next to the bar), and the day themes of the last loaded week are remembered in localStorage (recepten-menu-themes, removed at logout with the rest of the menu). Caveat: on a device that never loaded the menu, the first load has no themes yet, so rows with a theme grow by the theme line once.
<!-- SECTION:NOTES:END -->
