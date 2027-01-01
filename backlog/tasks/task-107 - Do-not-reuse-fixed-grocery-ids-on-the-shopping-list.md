---
id: TASK-107
title: Do not reuse fixed grocery ids on the shopping list
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-31T23:27:42Z'
updated_date: '2027-01-01T12:20:00Z'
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
- [x] #1 A new fixed grocery never gets the id of one removed before (for example AUTOINCREMENT, or a key that is not the row id)
- [x] #2 Removing a fixed grocery clears its marks and cart claims
- [x] #3 A test: remove the last fixed grocery, add one, and the new line has no old marks
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0038 rebuilds shopping_fixed with AUTOINCREMENT, keeping every id. So that no id a key still refers to comes back, it inserts and removes a placeholder row with the highest id found in shopping_marks, picnic_cart and picnic_proposals keys ('f:<id>'); AUTOINCREMENT then remembers it (this avoids writing sqlite_sequence). Checked with sqlite3 on copies: with and without groceries, with a mark above and below the highest id. Removing a fixed grocery now also removes its Picnic cart claims and proposals, next to its marks (week counts live in shopping_marks). Ticks a phone keeps under the old key can no longer match a new grocery, as the id is never given again. Test: add, mark, claim, remove, add again: a higher id and no old marks.
<!-- SECTION:NOTES:END -->
