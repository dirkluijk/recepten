---
id: TASK-40
title: Start new pages at the top and restore the list on back
status: Done
assignee: []
created_date: '2026-12-13T18:20:57Z'
updated_date: '2026-12-13T18:28:12Z'
labels:
  - app
dependencies: []
ordinal: 38000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Reported by Dirk on iOS: scroll down the overview, open a recipe, and the recipe page opens halfway instead of at the top. The app uses a declarative BrowserRouter without scroll handling, so the window keeps its scroll position on every navigation. New pages should start at the top; back (browser back or swipe) should restore the previous position on the overview.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Opening a page (link, button) starts at the top
- [x] #2 Back and forward restore the scroll position the page had
- [x] #3 Changes within a page (search, filters, servings) keep the position
- [x] #4 Works with the route View Transitions and on iOS Safari
- [x] #5 Covered by an e2e test, also in WebKit
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause: the declarative BrowserRouter has no scroll handling (ScrollRestoration needs a data router), so the window kept its position on every navigation, and the browser's own restoration on back ran before the new page was rendered. useRouteTransition now owns it: history.scrollRestoration is manual, the position of the page you leave is kept per location key, and when the new location is shown a push or replace scrolls to the top, back or forward to the kept position (top when unknown), and a change within the same page (search params such as servings or filters) keeps the position. The scroll runs in a layout effect on the shown location, inside the View Transition's flushSync, so the snapshot of the new page is already at the right place. Tests: scrollTarget unit test; e2e/scroll.spec.ts runs in Desktop Chrome, Pixel 7 and a new iPhone 13 (WebKit) project and failed in all three before the fix. CI now also installs WebKit.

Live in version cff3bb90 (sha 07285c4) on 2026-12-13 19:27 (18:27 UTC).
<!-- SECTION:NOTES:END -->
