---
id: TASK-46
title: Recipe version history
status: To Do
assignee: []
created_date: '2026-12-13T21:12:43Z'
labels:
  - shaping
  - editing
dependencies: []
ordinal: 44000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Keep a version history for each recipe: every edit saves the previous state. Editors can see the history of a recipe, review what changed per version (a diff), and probably restore an older version. Idea from Dirk (13 Dec 2026); not shaped yet, no implementation started.

Open questions for shaping: what to store (full snapshot or diff), who and when per version, restore yes or no, retention, whether photos are included, read access for non-editors.

Touches: a D1 migration (the next number after the latest), editor-only worker endpoints and the UI; needs Nora's review before main. Edits made before the history exists can only be recovered through D1 Time Travel.
<!-- SECTION:DESCRIPTION:END -->
