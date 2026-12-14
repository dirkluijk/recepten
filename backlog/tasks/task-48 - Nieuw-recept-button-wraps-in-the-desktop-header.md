---
id: TASK-48
title: Nieuw recept button wraps in the desktop header
status: To Do
assignee: []
created_date: '2026-12-14T09:26:59Z'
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
- [ ] #1 The button never wraps (white-space: nowrap)
- [ ] #2 Below the breakpoint where 'Nieuw recept' no longer fits it reads 'Nieuw', with the aria-label 'Nieuw recept'
- [ ] #3 Wider viewports keep 'Nieuw recept'
<!-- AC:END -->
