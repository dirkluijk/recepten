---
id: TASK-61
title: Day sheet folds up on a phone while searching a dish
status: Done
assignee: []
created_date: '2026-12-14T19:08:33Z'
labels:
  - ui
  - weekmenu
dependencies: []
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On an iPhone with the keyboard open, the day sheet showed about two suggestions: title, theme, presence and guests stayed above the dish field. Dirk chose variant A with the two labels from C (design/plansheet in the mission home): on a phone, focusing the dish field grows the sheet to the full visible height, folds the header into one line ("Ma 21 dec" with who eats and the guests as labels, plus Klaar), and lets the suggestions run to just above the keyboard. Picking a dish or leaving the field opens the sheet up again.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Below 720 px, focusing the dish field makes the day sheet as tall as the visible area (visualViewport, falling back to 100dvh without it)
- [x] #2 The header folds into one line with the short date, who eats at home and the guests, and a Klaar button
- [x] #3 The suggestions reach the bottom of the visible area and not past it
- [x] #4 Picking a dish or leaving the field opens the sheet up again
- [x] #5 From 720 px up nothing changes
- [x] #6 e2e at 390 px in light and dark, and a wide-screen check
<!-- AC:END -->
