---
id: TASK-26
title: Suggest inspiration and freezer items when planning, with a planned state
status: To Do
assignee: []
created_date: '2026-12-12T23:37:23Z'
labels:
  - weekmenu
dependencies: []
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The dish field in Plan volgende week and the day sheet suggests recipes, ideetjes, makkelijk items and freezer items. Planned items show 'gepland'; after the day an ideetje disappears and a freezer count goes down by one. Shape: mission home inspiratie-shape.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Suggestions include recipes, ideetjes, makkelijk items and freezer items, labelled by kind
- [ ] #2 On the day with the easy theme, makkelijk items are suggested first
- [ ] #3 A planned ideetje or freezer item shows 'gepland' in its list
- [ ] #4 After the day has passed, an ideetje is gone from Inspiratie but visible in Wat aten we?, and a freezer count drops by one (removed at 0)
- [ ] #5 Removing the dish from the menu before the day restores the item
- [ ] #6 An eaten ideetje offers 'Maak er een recept van', opening the editor with the title filled in
<!-- AC:END -->
