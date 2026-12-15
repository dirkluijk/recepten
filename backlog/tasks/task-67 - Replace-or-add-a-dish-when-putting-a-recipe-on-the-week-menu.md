---
id: TASK-67
title: Replace or add a dish when putting a recipe on the week menu
status: To Do
assignee: []
created_date: '2026-12-15T16:19:42Z'
labels:
  - weekmenu
dependencies: []
ordinal: 67000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In 'Zet op het weekmenu' a day that already has a dish now always gets the recipe added. Middle route chosen by Dirk: for a day with one or more dishes, choose per dish whether the recipe replaces it, or add the recipe next to them. Source: ideas-later 2026-12-13.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On a day without dishes, tapping the day adds the recipe as now
- [ ] #2 On a day with dishes, each dish offers to be replaced by the recipe, and there is a separate choice to add it next to them
- [ ] #3 Replacing keeps the dish's position on the day and puts back what the replaced dish took from the freezer or the idea lists, as removing it in the day sheet does
- [ ] #4 The confirmation says what happened, for example 'Vervangen op woensdag' or 'Toegevoegd aan woensdag'
- [ ] #5 The server change is editor-only, behind the same origin check as the other /api/menu writes, with tests
<!-- AC:END -->
