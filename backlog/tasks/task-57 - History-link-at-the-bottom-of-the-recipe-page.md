---
id: TASK-57
title: History link at the bottom of the recipe page
status: Done
assignee: []
created_date: '2026-12-14T10:25:00Z'
labels:
  - ui
dependencies:
  - TASK-46
ordinal: 57000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The Geschiedenis link for editors (TASK-46 slice B) sits right under Zet op het weekmenu, between the main actions of the recipe page. It moves to the bottom of the page as a quiet text link, so the actions stay calm.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Geschiedenis is a quiet text link for editors at the bottom of the recipe page, after the steps and the note, not between the actions
- [x] #2 The actions that stay (Zet op het weekmenu, cook, share, print, PDF) keep calm spacing at 390px and on desktop, light and dark
- [x] #3 Visitors do not see the link, and print and PDF do not change
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- `HistoryLink` in `RecipePage.tsx` moved from between Zet op het weekmenu and the action buttons to the end of the Bereiding section, after the note. It is still only for editors and still leads to `/recept/:slug/geschiedenis`.
- `.recipe-history-link` gets 32px space above it and the subtle text colour; it keeps the 44px tap height of `.text-button`.
- The header now goes straight from Zet op het weekmenu to the actions, as before TASK-46 slice B. The link sits inside the screen-only recipe layout, so print and the PDF do not change.
- Checked at 390px and 1280px, light and dark (design/history-link in the mission home). A test checks the link comes after the steps and outside the header, and that visitors do not see it.
- Coordinated with Dave (slice 8): his slice C works on the history page itself, not on the recipe page.
- Review nit (not changed): the test checks the link comes after the Bereiding heading and outside the header, not explicitly that it comes after the note.
<!-- SECTION:NOTES:END -->
