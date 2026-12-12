---
id: TASK-21
title: 'Week menu W4: day themes in Beheer'
status: Done
assignee: []
created_date: '2026-12-12T19:48:18Z'
updated_date: '2026-12-12T21:09:45Z'
labels:
  - weekmenu
dependencies: []
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Day themes per weekday as a hint in the week menu and the plan screen, managed in /beheer. Seed: di makkelijk, wo nieuw recept, do vis, zo toetjes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Table day_themes seeded with Di Vergeten of makkelijk, Wo Nieuw recept, Do Visdag, Zo Toetjesdag with emoji
- [x] #2 Section Dagthema's in /beheer with emoji and name per weekday, saved per row
- [x] #3 Theme hints show on days in the week view, the day sheet and the plan screen
- [x] #4 Tests cover the API and the section
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0010 adds day_themes (ISO weekday 1 to 7) with the four seeded themes. GET /api/menu/themes and PUT /api/menu/themes/:weekday are for editors only; PUT upserts in one statement and an empty name removes the theme. The week menu returns themes with each week, and the hint shows on the day rows, the day sheet and the plan screen. /beheer has a Dagthema's section with emoji and name per weekday, saved per row, and the page title is now Beheer.
<!-- SECTION:NOTES:END -->
