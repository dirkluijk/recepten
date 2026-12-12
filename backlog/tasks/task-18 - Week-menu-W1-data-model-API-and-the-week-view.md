---
id: TASK-18
title: 'Week menu W1: data model, API and the week view'
status: To Do
assignee: []
created_date: '2026-12-12T19:48:17Z'
updated_date: '2026-12-12T19:48:32Z'
labels:
  - weekmenu
dependencies: []
ordinal: 18000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Private week menu for the editors: data model and editor-only API, the week view for this and next week, the day sheet to edit one day, the Weekmenu tab for editors, and servings from the number of eaters. Design: design/weekmenu/spec.md in the mission, shape: weekmenu-shape.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Tables menu_days and menu_dishes; the household is the editors (EDITOR_EMAILS), named after their account
- [ ] #2 API under /api/menu only for signed-in editors: anonymous gets 401, and no menu data in public responses
- [ ] #3 Week view /weekmenu with Deze week and Volgende week, a row per day with dishes and presence, today marked
- [ ] #4 Day sheet edits presence (who is home, guests) and dishes (recipe from the book or free text with optional link) and saves one day
- [ ] #5 Recipe links from the menu carry ?p= with the number of eaters, so the recipe and cooking mode scale
- [ ] #6 Tab Weekmenu replaces Zoeken for editors; a Weekmenu link in the desktop top bar
- [ ] #7 This and next week read offline for editors; the cache is cleared at logout and never filled for anonymous visitors
- [ ] #8 Reviewed by Nora before deploy; tests cover access, API and the views
<!-- AC:END -->
