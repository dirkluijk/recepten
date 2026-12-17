---
id: TASK-84
title: Polish the comments UI
status: Done
assignee: []
created_date: '2026-12-17T08:23:02Z'
labels:
  - ui
dependencies:
  - TASK-82
ordinal: 84000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Look and feel of the 'Opmerkingen' log on the recipe page, by Jules, after TASK-82. Adds an edit button for one's own comments.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Own comments have an edit button that opens the comment in place, with save and cancel
- [x] #2 The log and the form get a calm look that fits the recipe page, light and dark, phone and desktop
- [x] #3 Another editor's comments show no edit or delete actions
- [x] #4 AA contrast and a keyboard path for adding, editing and deleting
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- UI only; the existing PUT `/api/edit/comments/:id` takes the same body as adding.
- Log: each comment is a row with the reaction in a small tinted circle (a quiet dot when there is none), "Naam · 14 december" (the year only when it is not this year) and the text. Own comments get two icon buttons, Bewerk and Verwijder; another editor's comments get none. A calm empty state: "Nog geen opmerkingen. Schrijf op wat opviel na het eten."
- Edit in place: Bewerk swaps the row for the same form, filled in, with Annuleer and Bewaar. The text field gets focus with the cursor at the end, Escape cancels, and after saving or cancelling the focus goes back to that comment's Bewerk button. A failed save keeps the edit open with the error.
- Form: a quiet card on the surface colour with the text first (it grows with the text), then Gegeten op and the three reactions as round toggle buttons named Heerlijk, Goed and Twijfel for screen readers (also in the log, as role img). The buttons sit in a footer row on the right; the left of that row is left free for the public/private switch of TASK-83.
- Anchor #opmerkingen: the section has scroll-margin and takes focus after the scroll, so a screen reader starts there too.
- `AutoGrowTextarea` now passes a ref through (React 19 ref prop) next to its own.
- Checked at 390 and 1280, light and dark, also editing and empty (design/comments in the mission home). Tests: component tests for edit with save and cancel and focus, no actions on another's comment, reaction names, the empty state; the e2e edits a comment by keyboard focus.
- TASK-82 nits taken along: the comment tests restore `Element.prototype.scrollIntoView` after each test, and the doc comments in `ManageReminders.tsx` and `push/device.ts` name new comments next to the freezer and plan reminders.
<!-- SECTION:NOTES:END -->
