---
id: TASK-18
title: 'Week menu W1: data model, API and the week view'
status: Done
assignee: []
created_date: '2026-12-12T19:48:17Z'
updated_date: '2026-12-12T20:50:12Z'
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
- [x] #1 Tables menu_days and menu_dishes; the household is the editors (EDITOR_EMAILS), named after their account
- [x] #2 API under /api/menu only for signed-in editors: anonymous gets 401, and no menu data in public responses
- [x] #3 Week view /weekmenu with Deze week and Volgende week, a row per day with dishes and presence, today marked
- [x] #4 Day sheet edits presence (who is home, guests) and dishes (recipe from the book or free text with optional link) and saves one day
- [x] #5 Recipe links from the menu carry ?p= with the number of eaters, so the recipe and cooking mode scale
- [x] #6 Tab Weekmenu replaces Zoeken for editors; a Weekmenu link in the desktop top bar
- [x] #7 This and next week read offline for editors; the cache is cleared at logout and never filled for anonymous visitors
- [x] #8 Reviewed by Nora before deploy; tests cover access, API and the views
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tables menu_days (date, away as JSON of editor e-mails, guests) and menu_dishes (recipe_id or free text with url; a recipe dish keeps its title in text). The household is EDITOR_EMAILS, named after the account name (editable on the account page) or the e-mail local part. API under /api/menu behind the same host check and editor middleware as /api/edit (401 for anonymous, writes need the own origin), answers private, no-store. The service worker caches /api/menu/weeks/* network first with only 200 answers; the menu page also fetches next week in the background so both weeks read offline. Offline the session cannot be checked, so a device that read the menu before may show the cache; a 401 online or logging out removes the cache, the drafts and that flag. Reviewed by Nora (fe19d74): fixed reading next week offline and neutral names in test fixtures.

Known limit: recipe dishes reference recipes with ON DELETE SET NULL, so a re-import that deletes and inserts recipes turns menu recipe links into plain text (the title stays). Not fixed: the import does not run again (see the README warning).
<!-- SECTION:NOTES:END -->
