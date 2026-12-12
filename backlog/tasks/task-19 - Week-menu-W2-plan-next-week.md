---
id: TASK-19
title: 'Week menu W2: plan next week'
status: To Do
assignee: []
created_date: '2026-12-12T19:48:18Z'
updated_date: '2026-12-12T19:48:32Z'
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
- [ ] #1 /weekmenu/plannen?week= with seven day editors and one Bewaar week
- [ ] #2 Draft kept in localStorage per week until saved or cancelled; cancel with changes asks first
- [ ] #3 PUT of the whole week in one batch
- [ ] #4 From Wednesday a prominent Plan volgende week while fewer than 7 days are planned; Plan deze week when this week is empty
- [ ] #5 Tests cover the draft, saving and the plan bar
<!-- AC:END -->
