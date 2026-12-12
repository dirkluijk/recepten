---
id: TASK-24
title: Fix the spacing of a recipe dish in the week menu on desktop
status: To Do
assignee: []
created_date: '2026-12-12T22:25:41Z'
labels:
  - bug
dependencies: []
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On desktop, a day whose dish links to a book recipe (seen with Palak Paneer on Wednesday) renders the dish far too large: the title is offset to the right in the serif heading style, with a big empty area below it, as if a recipe card or photo placeholder style leaks into the menu row. Free-text dishes look fine. Reported by Dirk with a screenshot on 2026-12-12.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A recipe dish in the week menu has the same row height and alignment as a free-text dish on desktop
- [ ] #2 Mobile layout is unchanged
- [ ] #3 A visual or e2e check covers a recipe dish on a desktop viewport
<!-- AC:END -->
