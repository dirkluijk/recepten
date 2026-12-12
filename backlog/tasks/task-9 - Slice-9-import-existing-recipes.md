---
id: TASK-9
title: 'Slice 9: import existing recipes'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:15Z'
updated_date: '2026-12-12T17:37:35Z'
labels:
  - mvp
dependencies:
  - TASK-1
ordinal: 9000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Parse the PDF text into structured JSON outside the repo, collect questions for Dirk, then load into D1. Can run in parallel from slice 1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An import script turns the PDF text into recipe JSON matching the slice 1 model
- [ ] #2 The source PDF, intermediate JSON and output live outside the repo
- [ ] #3 Unclear amounts and inconsistencies are listed as questions for Dirk
- [ ] #4 The script loads the approved data into local D1 and, after slice 10, into production
- [ ] #5 The book's Tijdrovend label is imported as tijdrovend, as it is in the book
<!-- AC:END -->
