---
id: TASK-64
title: Open the app on the week menu
status: Done
assignee: []
created_date: '2026-12-15T08:13:22Z'
labels:
  - ui
  - weekmenu
dependencies: []
ordinal: 64000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Mira's wish: the app opens on the week menu. Dirk chose a setting per person under Mijn > Weergave, "Openen op: Weekmenu / Receptenboek", default Weekmenu. Stored like the theme: per device (localStorage recepten.start), because the Weergave settings are per device.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Mijn > Weergave has "Openen op" with Weekmenu and Receptenboek for editors; default Weekmenu; remembered on this device
- [x] #2 A bare start on "/" (no query or hash) opens /weekmenu for signed-in editors, replacing "/" so Back leaves the app
- [x] #3 Visitors, shared links (a recipe, a search, a chapter) and a later tap on Recepten open as they are
- [x] #4 The PWA start_url stays "/"; no server change
- [x] #5 Unit tests and e2e at 390 px and desktop
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/lib/startPage.ts: useStartPage in App checks once, when the session is known, whether the page first loaded on a bare "/" and redirects with replace. The start_url "/" in the manifest does not need to change: the check is on the first load, so every app start counts and in-app navigation to "/" does not. Unit tests default to the book via src/test/setup.ts, e2e via an init script in auth.spec.ts.
<!-- SECTION:NOTES:END -->
