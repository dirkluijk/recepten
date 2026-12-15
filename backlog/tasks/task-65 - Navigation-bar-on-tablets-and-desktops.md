---
id: TASK-65
title: Navigation bar on tablets and desktops
status: Done
assignee: []
created_date: '2026-12-15T09:38:10Z'
labels:
  - ui
dependencies: []
ordinal: 65000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From 720 px up, where the tab bar is hidden, a slim navigation bar shows the wordmark, the tabs Receptenboek and Weekmenu with a clear current state, and on the right Nieuw recept and the initial. The book's own bar keeps only the search and Filters. Variant B of the design in design/desktop-nav (mission home). Phones are unchanged.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 From 720 px: navigation bar with wordmark, Receptenboek and Weekmenu tabs (aria-current on the current one), Nieuw recept and the initial
- [x] #2 Receptenboek is current on the book and recipe pages, Weekmenu on the week menu and its lists
- [x] #3 The book's bar keeps search and Filters, without a second wordmark, Weekmenu link, Nieuw recept or initial
- [x] #4 Hidden in print; phones (390 px) keep the tab bar and no navigation bar
- [x] #5 e2e at 1024 and 1280 in light and dark: current tab, nothing cut off, bar above the search
<!-- AC:END -->
