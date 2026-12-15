---
id: TASK-68
title: 'Zones step 3: wipe the week in the planner with undo, and drag on desktop'
status: To Do
assignee: []
created_date: '2026-12-15T16:19:42Z'
labels:
  - weekmenu
dependencies: []
ordinal: 68000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Step 3 of the zones concept (design/zones in the mission home). In 'Plan volgende week' a 'Week leegmaken' action wipes the draft week from top to bottom, with five seconds to undo. On desktop, freezer items and ideas can also be dragged onto a day; the existing buttons stay, so nothing is drag-only.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 'Week leegmaken' in the planner clears all days of the draft and shows 'Week leeggemaakt' with 'Ongedaan maken' for five seconds; undo puts every day back exactly
- [ ] #2 Nothing is saved until the planner is saved as before; wiping never touches past days
- [ ] #3 With reduced motion the wipe has no animation, the undo still works
- [ ] #4 On desktop with a pointer, freezer items and ideas can be dragged onto a day row, with a visible drop target; every drag action also works with the existing buttons and the keyboard
- [ ] #5 Works in light and dark with AA contrast
<!-- AC:END -->
