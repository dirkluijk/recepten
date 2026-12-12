---
id: TASK-20
title: 'Week menu W3: history and the recipe page'
status: Done
assignee: []
created_date: '2026-12-12T19:48:18Z'
updated_date: '2026-12-12T21:09:45Z'
labels:
  - weekmenu
dependencies: []
ordinal: 20000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
What did we eat: earlier weeks newest first with a month sheet to jump to a date. The recipe page shows when the recipe was last eaten and when it is planned, and can put the recipe on the menu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 /weekmenu/geschiedenis with paged weeks and Naar datum (month sheet with dots)
- [x] #2 Recipe page for editors: Laatst gegeten and Op het menu, with a link to the history at that date
- [x] #3 Zet op het weekmenu on the recipe page reuses the day choice and adds the recipe to that day
- [x] #4 Tests cover history paging, the recipe info and adding to the menu
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
/weekmenu/geschiedenis loads 8 weeks per page from GET /api/menu/history?before=&weeks= (newest first, empty weeks left out) and loads more when the end of the list scrolls into view; a failed page shows a message and the button stays. Naar datum opens a month sheet with a dot on days that have a menu (GET /api/menu/months/:month); picking a day jumps to ?datum= and marks that day. The recipe page shows editors Laatst gegeten (with times this year and a link to the history at that date) and the next planned date from GET /api/menu/recipes/:slug; it hides itself on a 401. Zet op het weekmenu opens a sheet with this or next week and the days, and POSTs to /api/menu/days/:date/recipes. Left open: two older noDescendingSpecificity warnings in styles.css (.install-card img, .menu-dish svg).
<!-- SECTION:NOTES:END -->
