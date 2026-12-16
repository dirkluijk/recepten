---
id: TASK-76
title: Confetti when a week menu is full
status: Done
assignee: []
created_date: '2026-12-16T19:00:00Z'
labels:
  - weekmenu
  - ui
dependencies: []
ordinal: 76000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A small reward for planning: when you fill the last open day of this week or next week, a short, calm burst of confetti in the theme colours. A week counts as full by the same rule as the plan bar: every day has a dish or has nobody home.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 When a user action (day sheet, planner, Zet op het weekmenu, planning from Vriezer) plans the last open day of this week or next week, one short, calm confetti burst plays in the theme colours, light and dark
- [x] #2 No confetti when a week that is already full is loaded or reloaded, and never twice for the same week on the same device
- [x] #3 No confetti with prefers-reduced-motion
- [x] #4 No new heavy dependency: a small own canvas animation
- [x] #5 Unit tests for the "week just filled" logic and an e2e test
- [x] #6 A line in Wat is er nieuw
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- `src/menu/celebrate.ts`: `weekJustFilled(before, after)` uses `plannedDays` from `shared/plan.ts`, the same rule as the plan bar. `celebrateFilledWeek` plays only for this week or next week, not with reduced motion, and once per week per device (`recepten.confetti` in localStorage, last 12 weeks). A reduced-motion save does not use up the week.
- Called right after a successful save in the four places a user plans: the day sheet on the week menu, the planner (Bewaar week), Zet op het weekmenu on a recipe and Plan in Vriezer. Each builds the week as it will be after the save (`withSavedDay`, `withSavedWeek`, `withAddedDish`), so loading or reloading a week never plays it.
- `src/lib/confetti.ts`: a small canvas of 70 paper bits from the middle of the screen, 1.6 s, fading out, then removed. Colours are the chapter colours and the accent, resolved through the theme so light and dark each get their own shade. No dependency, `pointer-events: none`, hidden in print.
- No switch in Mijn: it plays once per week and reduced motion turns it off; Weergave stays as it is.
- Tests: `src/menu/celebrate.test.ts` (just filled, nobody home, already full, other weeks, once per week, reduced motion) and an e2e in `e2e/auth.spec.ts` that fills the last open day of next week in the day sheet, sees the canvas once, and sees nothing after a reload. Screenshots at 390px light and dark in the mission home under design/confetti.
<!-- SECTION:NOTES:END -->
