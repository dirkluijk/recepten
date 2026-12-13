---
id: TASK-31
title: 'Wat is er nieuw: a small changelog in plain Dutch'
status: Done
assignee: []
created_date: '2026-12-13T00:09:26Z'
updated_date: '2026-12-13T00:09:32Z'
labels:
  - ui
dependencies: []
ordinal: 30000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A static changelog in the repo, shown on /wat-is-er-nieuw, in warm plain Dutch without technical words or names of people. Linked from the overview footer (also signed out and offline) and from Beheer, with a small dot while there is unread news (remembered in localStorage). Filled back to Saturday evening 12 December from the visible changes in git log.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Static data in src/whatsnew/changelog.ts, newest day first, no endpoint, no names of people
- [x] #2 /wat-is-er-nieuw shows the days with short lines, works signed out and offline
- [x] #3 Linked from the overview footer for everyone and from Beheer for editors
- [x] #4 A small dot shows next to the link until the page was opened, remembered in localStorage
- [x] #5 Tests cover the link, the dot and the absence of technical words
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Changelog for 12 and 13 December written from git log since 2026-12-12 18:00, visible changes only, small fixes bundled. Add a new day at the top of changelog.ts with each user-visible change; the dot then shows again. Pushed to main, not deployed (deploy by the MVP builder).
<!-- SECTION:NOTES:END -->
