---
id: TASK-5
title: 'Slice 5: edit recipes'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:15Z'
updated_date: '2026-12-12T16:45:20Z'
labels:
  - mvp
dependencies:
  - TASK-4
ordinal: 5000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Create, edit and delete recipes for signed-in editors; chapters and labels are manageable.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Signed-in editors can create, edit and delete a recipe
- [ ] #2 The editor supports structured ingredients, ingredient groups, steps, notes, labels, chapter and country
- [ ] #3 Chapters and labels can be added, renamed and removed
- [ ] #4 Input is validated on the server; invalid input returns a clear error
- [ ] #5 Anonymous users see no edit controls and cannot call write routes
- [ ] #6 Labels get an allows_possible flag in a migration; only Vegan and Alcoholvrij allow 'mogelijk', and the editor shows a three-way toggle (Nee, Ja, Mogelijk) for those and a plain switch for the rest
<!-- AC:END -->
