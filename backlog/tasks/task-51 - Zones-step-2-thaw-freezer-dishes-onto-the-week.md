---
id: TASK-51
title: 'Zones step 2: thaw freezer dishes onto the week'
status: Done
assignee: []
created_date: '2026-12-14T09:37:34Z'
labels:
  - ui
  - weekmenu
dependencies: []
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Step 2 of the zones concept (direction C): a dish planned from the freezer thaws onto the week with a short frost-to-clear transition, and a line under it shows how many are left in the freezer, with the number ticking in. Pinning an idea is part of the same step but needs a data change, so it is proposed and not built.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Planning a freezer dish in the day sheet or the plan screen marks it on the week with a short frost-to-clear transition
- [x] #2 Under that dish a line shows how many are left in the freezer, with the number ticking in; it goes away after a few seconds
- [x] #3 With reduced motion there is no transition, the line still shows
- [x] #4 Works in light and dark with AA contrast; no drag-only actions
- [x] #5 Pinning an idea: menu_ideas.pinned_at (migration 0016), PATCH /api/menu/ideas/:id {pinned} for editors only, MenuIdea.pinned, pinned ideas first in Inspiratie and in the planner
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/menu/thaw.ts works out which freezer dishes were added (or got a larger amount) compared with the saved days, and how many are left after them. The day sheet hands them straight to the week; the plan screen leaves them in sessionStorage for the week view, which takes them once. The dish li gets data-thaw; motion.css animates it only with prefers-reduced-motion: no-preference. The line clears after 6 s.

Review (Nora, light): ready. Nit, not fixed: the thaw is matched on the freezer item id only, so if the same freezer item is twice on one day, both dishes thaw.

Pinning (after Dirk's yes): migration 0016_idea_pinned.sql adds pinned_at; the idea list orders by pinned_at (newest pin first), then id; PATCH takes a strict {pinned: boolean} under the existing /menu/* editor middleware and origin check. The planner keeps the server order, so pinned ideas come first there too. Inspiratie pins optimistically, the row lifts once (no-preference only) and takes the note tint.
<!-- SECTION:NOTES:END -->
