---
id: TASK-41
title: Count a freezer dish added to a past, unsettled day as used
status: To Do
assignee: []
created_date: '2026-12-13T18:52:43Z'
labels:
  - weekmenu
dependencies: []
ordinal: 39000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Follow-up of TASK-38. A freezer dish added to a day before today that has not been settled yet does not count as use in the planner (freezerChangeOfDays) or in the server check (checkFreezerAmounts), while the next settlement in listFreezer does take it off the count. So the last free portion can be put on yesterday and on tomorrow, and the item disappears at the settlement while tomorrow still has it. b7d26f0 leaves past days out on purpose and does not cover this. Possible fix: skip a past day only for items already in freezer_used for that date, or count additions on past days as use.
<!-- SECTION:DESCRIPTION:END -->
