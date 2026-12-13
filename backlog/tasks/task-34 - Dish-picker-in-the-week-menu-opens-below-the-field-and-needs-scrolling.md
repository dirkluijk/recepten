---
id: TASK-34
title: Dish picker in the week menu opens below the field and needs scrolling
status: To Do
assignee: []
created_date: '2026-12-13T00:44:20Z'
labels: []
dependencies: []
ordinal: 33000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
When adding a dish to the week menu (plan next week and the day sheet), the suggestion dropdown opens below the input on both desktop and mobile, so you have to scroll down to see it. It should open upwards (or flip) when there is not enough room below, and stay inside the viewport, also with the mobile keyboard open. Reported by Dirk on 2026-12-13.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The dropdown flips above the field when there is not enough room below
- [ ] #2 It stays fully visible without scrolling on desktop and mobile, including with the iOS keyboard open
- [ ] #3 Covered by a test or e2e check
<!-- AC:END -->
