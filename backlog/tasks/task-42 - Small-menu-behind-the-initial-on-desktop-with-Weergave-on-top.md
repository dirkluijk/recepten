---
id: TASK-42
title: Small menu behind the initial on desktop, with Weergave on top
status: Done
assignee: []
created_date: '2026-12-13T18:52:44Z'
labels: []
dependencies: []
ordinal: 40000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Follow-up of TASK-32. On desktop, the initial in the top bar opens a small menu with Weergave on top, instead of going straight to Mijn.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 On tablets and desktops the initial opens a small menu with the name and e-mail, Weergave (Licht, Donker, Systeem) on top, then Account, Meldingen, Beheer and Log uit
- [x] #2 Keyboard: Enter opens with the focus in the menu, Escape closes and puts the focus back on the initial; a click elsewhere or on a link closes it
- [x] #3 Nothing cut off at 1024 and 1280 in light and dark (e2e); phones keep Mijn in the tab bar
<!-- AC:END -->
