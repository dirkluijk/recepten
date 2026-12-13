---
id: TASK-38
title: Plan freezer items with an amount
status: Done
assignee: []
created_date: '2026-12-13T08:23:41Z'
updated_date: '2026-12-13T08:42:46Z'
labels:
  - weekmenu
dependencies: []
ordinal: 35000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A freezer item with a count can be planned in parts. When a freezer item with a count is picked in the planner (day sheet or Plan volgende week), you choose how many you use that day (default 1, at most what is still free). What is left stays available for other days: the picker and the Vriezer list show 'gepland 1 van 2' until everything is planned, then the item is fully 'gepland'. After the day the freezer counts down the chosen amount; removing or changing the dish before the day puts it back. Items without a count work as before. Request from Dirk via Vera.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Picking a freezer item with a count shows a stepper in the dish row, default 1, at most what is still free
- [x] #2 The picker and the Vriezer list show how much is planned ('gepland 1 van 2'); a fully planned item shows the planned chip as before and is not suggested
- [x] #3 After the day the count drops by the chosen amount; removing or changing the dish before the day changes nothing in the list
- [x] #4 Items without a count work as before
- [x] #5 Migration 0013 adds the amount to menu_dishes; tests cover the API, the picker and the dish row
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0013 adds menu_dishes.amount (null counts as one). A dish source takes an optional amount; GET /api/menu/freezer returns plannedAmount (sum of amounts on the menu from today on), and settling after the day takes the summed amount per item and day off the count once. In the planner, picking a freezer item with a count adds it with amount 1 and a stepper '1 van 3 porties' in the dish row, up to what is free. What is free accounts for the editor's own unsaved changes: the day sheet compares its draft with the saved day, the plan screen the whole week (freezerChange in src/menu/pantry.ts). The picker labels a freezer item 'Vriezer · gepland 1 van 2' once part is planned and leaves it out when all of it is; the Vriezer list shows 'gepland 1 van 2' under the name, and the planned chip only once all of it is planned. The server does not check the amount against the count. The e2e test now waits until the service worker has stored the freezer list before it goes offline; that step was racy before.

Nora's review (ready): (suggestion) freezerChange counts removing a freezer dish from a past day as freed, although that day was already taken off the count, so the picker and stepper allow one too many there; (nit) the last DayEditor test's queryByRole('option') checks nothing because the combobox is closed; (nit) PlanPage computes weekChange per day inside the map. Also: the full e2e run sometimes fails once on a toHaveAttribute check and passes on the next run (seen before this change too).

After the review: the planner leaves days before today out of what it frees or uses (freezerChangeOfDays), so removing a freezer dish from a past day frees nothing. The server refuses a save that plans more of a freezer item with a count from today on than there is ('Er is niet genoeg … in de vriezer.'), unless the save uses no more than before, so a week still saves after the count went down. The DayEditor test now opens the picker and checks that a fully planned item is not suggested; PlanPage computes the week's change once.

Nora's light review of the fix (ready): (suggestion) days before today count for nothing, also when a freezer dish is added there, while listFreezer still takes an unsettled past day off the count; so on 'Plan deze week' the last free portion can be put on yesterday and tomorrow, and the item disappears at the next settlement while tomorrow still has it. Possible fix: only skip a past day for items already in freezer_used for that date, or count additions on past days as use. (nit) In worker/db/menu.ts the doc comment of knownSources now sits above checkFreezerAmounts.

Open point (edge case, not fixed by decision of Vera): adding a freezer dish to a past day that is not settled yet does not count as use in the planner or the server check, while the next settlement does take it off the count. The JSDoc nit is fixed.
<!-- SECTION:NOTES:END -->
