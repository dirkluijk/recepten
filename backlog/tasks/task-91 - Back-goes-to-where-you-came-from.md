---
id: TASK-91
title: Back goes to where you came from
status: Done
assignee: []
created_date: '2026-12-22T17:57:12Z'
labels:
  - ui
dependencies: []
ordinal: 91000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The back button on a recipe always went to the list. It now goes back to the page you came from in the app (a linked recipe, the week menu, Blader, the dice), at the same scroll position, and only goes to the list for a page opened directly (a shared link, a push message).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Back on a recipe goes to the page before it in the app, at its scroll position; with nothing before it, to the list
- [x] #2 Earlier entries of the same page are skipped, so back after editing or cooking does not land on the same recipe or in cook mode
- [x] #3 The other fixed back buttons (history, recipe history, Account and Mijn pages), Stop in cook mode and Annuleer in the editor use the same helper
- [x] #4 Tests: recipe to linked recipe and back, week menu to recipe and back, opened directly to the list
- [x] #5 Changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/lib/back.ts keeps a trail next to the browser history: for every location key the entry before it (a push records the page it came from, a replace takes over the entry it replaced, back and forward change nothing). useBack(fallback) walks it, skipping entries of the same path, and goes navigate(-n) or else replaces with the fallback. The trail is fed from useRouteTransition, which also restores the scroll position on a back step. BackLink keeps the fallback as href, so opening in a new tab still works. The trail lives in memory: after a reload back goes to the fallback. From 720 px the round back button on a recipe is hidden as before (the top bar takes over). Unit tests for the trail and for the flows in BackButton.test.tsx; e2e at 390 light and 360 dark, plus the week menu at its scroll position.
<!-- SECTION:NOTES:END -->
