---
id: TASK-85
title: Plan freezer dishes, ideetjes and recipes both ways
status: Done
assignee: []
created_date: '2026-12-17T08:23:02Z'
labels:
  - weekmenu
dependencies: []
ordinal: 85000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Make planning from anywhere easy, in both directions, with one shared day sheet. (A) From the planner or a day: a 'Blader' browse view over recipes, freezer items and ideetjes/makkelijk, with Verras me (the dice per moment) inside. (B) From the Vriezer and Ideetjes pages: put an item on a day quickly, like 'Zet op het weekmenu' on a recipe. Starts with a concept by Jules (phone and desktop) before building; TASK-86 is part of the same concept.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A concept by Jules covers both directions on phone and desktop and is agreed by Dirk before building
- [x] #2 From the planner or a day, 'Blader' lets you browse and pick from recipes, freezer items and ideetjes/makkelijk, with search, and Verras me inside
- [x] #3 From a Vriezer or Ideetjes row, an item can be put on a day with the same day sheet as 'Zet op het weekmenu'
- [x] #4 Freezer amounts and the planned state behave as in the planner (TASK-38, TASK-26)
- [x] #5 Works in light and dark, on phone and desktop, without drag-only actions
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Concept: blader-design.md in the mission folder, all first options chosen by Dirk. Built in slices B, then A; C is TASK-86.

B (Jules): every row in Ideetjes and Makkelijk has Plan, like Vriezer, opening the shared PlanSheet through src/menu/IdeaPlanSheet.tsx and then the week. A planned idea only shows its day (it is tried once); an easy dish keeps Plan. Unit tests for which rows get Plan and the sheet; e2e at 390 light and 1280 dark, planning Pho onto a day.

A (Jules): Blader next to the dish field in the day sheet. It swaps the day sheet's content, so on a phone it is a tall sheet and on a computer it takes the place of the day panel (wider, two columns). Sources Recepten, Vriezer and Ideetjes (ideas and easy dishes); recipes filter by moment chips, then chapter chips of that moment, and a search. Verras me rolls within the open source (recipes as on the Inspiratie dice: not planned this week, not eaten in 3 weeks, never eaten double) and ticks the pick; rolling again swaps it. Klaar adds the ticked dishes to the draft day; Bewaar still saves. Escape goes back to the day. Freezer items use the same free amounts and default amount as the dish picker. A recipe saved for later (TASK-86) shows with a book icon under Ideetjes and goes on the day as that recipe, from its idea. Pure helpers in src/menu/browse.ts with unit tests; component tests in MenuPage.test.tsx; e2e at 390 light with reduced motion and 1280 dark.
<!-- SECTION:NOTES:END -->
