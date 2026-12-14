---
id: TASK-41
title: Count a freezer dish added to a past, unsettled day as used
status: Done
assignee: []
created_date: '2026-12-13T18:52:43Z'
updated_date: '2026-12-14T11:05:00Z'
labels:
  - weekmenu
dependencies: []
ordinal: 39000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Follow-up of TASK-38. A freezer dish added to a day before today that has not been settled yet does not count as use in the planner (freezerChangeOfDays) or in the server check (checkFreezerAmounts), while the next settlement in listFreezer does take it off the count. So the last free portion can be put on yesterday and on tomorrow, and the item disappears at the settlement while tomorrow still has it. b7d26f0 leaves past days out on purpose and does not cover this. Possible fix: skip a past day only for items already in freezer_used for that date, or count additions on past days as use.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A freezer dish now counts as used until it is settled, also on a day before today.

- Server (`checkFreezerAmounts` in `worker/db/menu.ts`): a dish on a past day counts unless `freezer_used` already has that item and date. The same goes for the dishes already saved in `menu_dishes`, so the planned amount includes past days that the freezer list has not settled yet. A settled past day still counts nothing, also when it is saved again.
- Planner (`freezerChangeOfDays` in `src/menu/pantry.ts`): on a past day, an item that the saved day did not have yet counts as used. An item the saved day already had counts as settled, so removing it frees nothing and raising its amount uses nothing, as the settlement takes each item and date off only once. The planner has no view of `freezer_used`; it relies on the freezer list having settled the saved past days when it was loaded.
- Tests: `worker/inspiration.test.ts` (yesterday plus tomorrow beyond the count is refused, a settled past day counts nothing again) and `src/menu/pantry.test.ts`.
<!-- SECTION:NOTES:END -->
