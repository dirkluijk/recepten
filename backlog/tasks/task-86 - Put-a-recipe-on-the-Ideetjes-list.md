---
id: TASK-86
title: Put a recipe on the Ideetjes list
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-17T08:23:02Z'
updated_date: '2026-12-17T09:30:35Z'
labels:
  - weekmenu
dependencies: []
ordinal: 86000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A recipe that looks nice for soon can go on the Ideetjes list from the recipe page, next to 'Zet op het weekmenu', to plan later. Such an idea links to the recipe, shows in Ideetjes and in Blader (TASK-85). Concept together with TASK-85. Open question: once the recipe is planned, does the idea leave the list or get ticked?
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The recipe page offers 'Op ideetjes' (or similar) next to 'Zet op het weekmenu' for editors; a recipe already on the list says so
- [ ] #2 The idea links to the recipe and shows its title (and photo where ideas show one) in Ideetjes and in Blader
- [ ] #3 Planning the idea puts the recipe itself on the day, with its link
- [ ] #4 What happens after planning (removed or ticked) is decided with Dirk in the concept and then built
- [ ] #5 Editor-only, behind the same origin check as the other /api/menu writes, with tests
<!-- AC:END -->
