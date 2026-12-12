---
id: TASK-19
title: 'Week menu W2: plan next week'
status: Done
assignee: []
created_date: '2026-12-12T19:48:18Z'
updated_date: '2026-12-12T20:58:42Z'
labels:
  - weekmenu
dependencies: []
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
One screen to plan a whole week: seven day cards with presence and a dish picker, a local draft until Bewaar, then saved in one request. From Wednesday the week menu shows a prominent Plan volgende week while next week is not full.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 /weekmenu/plannen?week= with seven day editors and one Bewaar week
- [x] #2 Draft kept in localStorage per week until saved or cancelled; cancel with changes asks first
- [x] #3 PUT of the whole week in one batch
- [x] #4 From Wednesday a prominent Plan volgende week while fewer than 7 days are planned; Plan deze week when this week is empty
- [x] #5 Tests cover the draft, saving and the plan bar
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
/weekmenu/plannen?week= shows seven day editors (the same DayEditor as the day sheet) and saves with PUT /api/menu/weeks/:week, all seven days in one D1 batch or none. The draft is kept in localStorage per week (recepten-plan-<week>) from the first change until Bewaar or Annuleer; logging out removes drafts. The week menu shows 'Plan deze week' while this week is empty, 'Plan volgende week' with the count on next week, and from Wednesday the same bar, prominent, on this week while next week has fewer than 7 planned days (a dish or nobody home). Next week is fetched once after this week, for that bar and for offline reading.
<!-- SECTION:NOTES:END -->
