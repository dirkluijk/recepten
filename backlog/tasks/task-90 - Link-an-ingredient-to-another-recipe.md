---
id: TASK-90
title: Link an ingredient to another recipe
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-22T16:22:15Z'
updated_date: '2026-12-22T16:22:20Z'
labels:
  - app
dependencies: []
ordinal: 90000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
An ingredient row can link to another recipe in the book, such as a sauce or a dough that has its own recipe (Dirk's example: Okonomiyaki-saus in the okonomiyaki recipe). The ingredient name becomes a link on the recipe page and in cook mode. First a read-only report of candidate rows in the live data (ingredient-recipe-links.md in the mission home), then the build, then applying the approved links through the same db functions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Migration 0027 adds an optional link per ingredient row to a recipe: ON DELETE SET NULL with the target's slug kept, relinked by slug on import (pattern of TASK-46/81/86); a recipe cannot link to itself
- [ ] #2 The editor offers 'Koppel aan recept' per ingredient, with search by title, and a way to take the link off; only editors can save it, behind the existing session and origin checks
- [ ] #3 On the recipe page and in cook mode the ingredient name links to that recipe; the PDF shows a small reference where that is simple
- [ ] #4 A change of a link saves a version like any other edit; import and export files carry the link
- [ ] #5 A read-only report of candidate rows in the live data lists recipe, ingredient row, target recipe and certainty
- [ ] #6 Approved links are applied to existing recipes through the same db functions, with a version and a reason, after Dirk agrees
- [ ] #7 Tests first; changelog line
<!-- AC:END -->
