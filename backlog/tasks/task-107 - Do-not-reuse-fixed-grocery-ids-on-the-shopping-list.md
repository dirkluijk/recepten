---
id: TASK-107
title: Do not reuse fixed grocery ids on the shopping list
status: To Do
assignee:
  - '@dave'
created_date: '2026-12-31T23:27:42Z'
labels:
  - weekmenu
  - api
dependencies:
  - TASK-72
ordinal: 107000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Point 6 of GPT-6.3 Astra's review (review-boodschappen.md, 1 Jan). shopping_fixed has id INTEGER PRIMARY KEY without AUTOINCREMENT (migrations/0028_shopping_list.sql:28), so SQLite can hand a new fixed grocery the id of the last one removed. Its line key 'f:<id>' would then pick up the old grocery's marks for a week (taken off, week count, Picnic cart claims) and the ticks a phone keeps under that key.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A new fixed grocery never gets the id of one removed before (for example AUTOINCREMENT, or a key that is not the row id)
- [ ] #2 Removing a fixed grocery clears its marks and cart claims
- [ ] #3 A test: remove the last fixed grocery, add one, and the new line has no old marks
<!-- AC:END -->
