---
id: TASK-48
title: Nieuw recept button wraps in the desktop header
status: Done
assignee: []
created_date: '2026-12-14T09:26:59Z'
updated_date: '2026-12-14T09:42:57Z'
labels:
  - ui
dependencies: []
ordinal: 46000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On a narrower desktop width (a window of about 1000px) the 'Nieuw recept' button in the header, next to the search field, Weekmenu and the avatar, breaks over two lines. Show 'Nieuw' there (same icon, aria-label stays 'Nieuw recept') and 'Nieuw recept' on wider viewports; never wrap. UI only.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The button never wraps (white-space: nowrap)
- [x] #2 Below the breakpoint where 'Nieuw recept' no longer fits it reads 'Nieuw', with the aria-label 'Nieuw recept'
- [x] #3 Wider viewports keep 'Nieuw recept'
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Measured logged in (Chromium, header with search, Weekmenu, Nieuw recept and the avatar): 'Nieuw recept' needs 165px and fits from 1050px; below that the button shrank and wrapped. It now reads 'Nieuw' below 1080px (the existing desktop breakpoint, with some room to spare) and 'Nieuw recept' from 1080px, with white-space: nowrap and aria-label 'Nieuw recept'. The e2e test checks one line and the label at 720 to 1400px.
<!-- SECTION:NOTES:END -->
