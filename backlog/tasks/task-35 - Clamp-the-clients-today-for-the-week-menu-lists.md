---
id: TASK-35
title: Clamp the client's today for the week menu lists
status: Done
assignee: []
created_date: '2026-12-13T08:12:50Z'
updated_date: '2026-12-13T08:17:52Z'
labels:
  - weekmenu
dependencies: []
ordinal: 34000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
GET /api/menu/ideas and /api/menu/freezer take the household's today from the x-today header. A phone with its clock set ahead would make the freezer count down too early, and that cannot be undone. Only accept a header date within one day of the server's date in Europe/Amsterdam; otherwise use the server's date. From Nora's review of TASK-26.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An x-today more than one day from the server's Amsterdam date is ignored
- [x] #2 A date within one day (time zones, around midnight) is still used
- [x] #3 Tests cover a clock set ahead for the freezer countdown
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
menuToday in worker/app.ts takes the x-today header only when it is the server's date in Europe/Amsterdam or one day before or after; anything else falls back to the server's date. The tests in worker/inspiration.test.ts now use dates relative to the server's date, with a clock three days ahead (no countdown) and one day ahead (still followed).

Nora's nits (light review, ready): the describe-level const base shadows the base URL name; the two new tests recompute serverToday instead of using base and day(); a run across Amsterdam midnight could make the day-off test flaky.

Nits taken along afterwards: the dates in the tests are named serverDate, the new tests reuse serverDate and day(), and the clock stands still at noon (fake Date, which the worker shares in tests), so a run across midnight changes nothing.
<!-- SECTION:NOTES:END -->
