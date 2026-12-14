---
id: TASK-53
title: Plan a freezer item from its Vriezer row
status: Done
assignee: []
created_date: '2026-12-14T10:17:45Z'
updated_date: '2026-12-14T10:17:53Z'
labels:
  - app
dependencies: []
ordinal: 52000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A 'Plan' action on every Vriezer row, as in the zones concept: it opens the day sheet of 'Zet op het weekmenu' (next week first, this week one tap away, what is planned per day), asks how many for an item with a count (TASK-38), adds the dish to that day and thaws it onto the week (TASK-51). Keyboard and screen reader friendly, light and dark, reduced motion. No drag on desktop yet.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every Vriezer row has a Plan button, disabled offline or when all of it is planned
- [x] #2 It opens the day sheet on next week and keeps the dishes already on the chosen day
- [x] #3 An item with a count asks how many, up to what is still free
- [x] #4 After planning the week opens and the dish thaws onto it
- [x] #5 Keyboard: Enter opens, Escape closes and the focus goes back to Plan; the sheet takes the focus
- [x] #6 No API change
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The day sheet of 'Zet op het weekmenu' is now PlanSheet (src/menu/PlanSheet.tsx): a title, optional controls above the days and an onConfirm(date, menu). RecipeMenu uses it with POST /days/:date/recipes as before; the Vriezer row uses it with the existing PUT /api/menu/days/:date: it takes the chosen day as loaded (dayToDraft), appends the freezer dish with source { kind: freezer, id, amount } (amount null without a count) and saves it with draftToBody, so presence, guests and other dishes stay. The server's freezer check (TASK-38) still refuses more than there is; its message shows in the sheet. After saving it remembers the thaw (thawsOf, rememberThaws) and opens /weekmenu?week=<week>, where TASK-51's frost and 'Nog N in de vriezer' line show (no transition with reduced motion). The Plan button is a text button with 'Plan <naam>' as its name and a calendar icon; disabled offline or when everything is planned. The sheet now takes the focus when it opens and gives it back to the button that opened it when it closes (also for 'Zet op het weekmenu'). No API or migration, so no Nora review was needed. Tests: FreezerPage (amount, kept dishes, no amount without a count, nobody-home day disabled, fully planned disabled, Escape and focus) and an e2e at 390px (keyboard Enter, amount, plan, thaw line on the week, 'gepland 2 van 3' back on Vriezer). Checked light and dark screenshots.
<!-- SECTION:NOTES:END -->
