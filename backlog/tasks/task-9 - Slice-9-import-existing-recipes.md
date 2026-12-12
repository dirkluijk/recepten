---
id: TASK-9
title: 'Slice 9: import existing recipes'
status: Done
assignee: []
created_date: '2026-12-12T15:57:15Z'
updated_date: '2026-12-12T21:12:50Z'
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
- [x] #1 An import script turns the PDF text into recipe JSON matching the slice 1 model
- [x] #2 The source PDF, intermediate JSON and output live outside the repo
- [x] #3 Unclear amounts and inconsistencies are listed as questions for Dirk
- [x] #4 The script loads the approved data into local D1 and, after slice 10, into production
- [x] #5 The book's Tijdrovend label is imported as tijdrovend, as it is in the book
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Status brought up to date on 2026-12-12; the import itself was done earlier that day. The PDF parser (parse.py), the source PDF, recipes.json, recipes.meta.json and questions.md live in the mission's import folder, outside the repo. Dirk answered the questions and the answers are applied in parse.py and recipes.json. scripts/import-recipes.ts (db:import, db:import:remote) loads the JSON into local and remote D1. Production holds 91 recipes, 38 of them labelled tijdrovend. The app is now the source of truth; the README warns against running db:import:remote again.
<!-- SECTION:NOTES:END -->
