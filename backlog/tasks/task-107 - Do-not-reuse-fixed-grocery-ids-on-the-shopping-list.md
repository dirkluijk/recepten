---
id: TASK-107
title: Do not reuse fixed grocery ids on the shopping list
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T23:27:42Z'
updated_date: '2027-01-01T12:48:16Z'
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
- [x] #2 Removing a fixed grocery clears its marks and proposals; its Picnic cart claims stay, so 'Vervang wat de app eerder toevoegde' still knows its packs
- [x] #3 A test: remove the last fixed grocery, add one, and the new line has no old marks
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0038 rebuilds shopping_fixed with AUTOINCREMENT, keeping every id. So that no id a key still refers to comes back, it inserts and removes a placeholder row with the highest id found in shopping_marks, picnic_cart and picnic_proposals keys ('f:<id>'); AUTOINCREMENT then remembers it (this avoids writing sqlite_sequence). Checked with sqlite3 on copies: with and without groceries, with a mark above and below the highest id. Removing a fixed grocery now also removes its Picnic cart claims and proposals, next to its marks (week counts live in shopping_marks). Ticks a phone keeps under an old key no longer match a new grocery, with one exception: a grocery removed before this migration whose marks were already cleared and that had no cart claim or proposal left no trace, so if it had the highest id, that id can be given once more. Test: add, mark, claim, remove, add again: a higher id and no old marks.

Nora's review: ready. Open (for Dirk): removing a fixed grocery also clears its 'added'/'removing' cart claims, so 'Vervang wat de app eerder toevoegde' (TASK-110) forgets its packs and they stay in the Picnic basket; now that ids are never reused, those claims could stay. Nit: the test does not check that proposals are cleared.

Follow-up (Vera's decision on Nora's suggestion 1): removing a fixed grocery no longer clears its Picnic cart claims, only its marks and proposals. Now that ids never come back a claim cannot attach to a new grocery, and 'Vervang wat de app eerder toevoegde' (TASK-110) still finds the packs. Claims are only read per line key or by the replace, so one without its line does no harm. AC2 changed to match. The test now also checks that proposals are cleared and that the claim stays.

Nora's re-review of the follow-up (088bd1a): ready, no new findings.
<!-- SECTION:NOTES:END -->
