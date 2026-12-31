---
id: TASK-98
title: Suggest Picnic products from earlier deliveries
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-31T18:41:58Z'
labels:
  - weekmenu
dependencies:
  - TASK-96
ordinal: 98000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Smart linking (Vera, 31 Dec, Dirk approved): read the products of the household's earlier Picnic deliveries, match them to the ingredient names of the book and the fixed groceries, and show a review list in Mijn > Boodschappen ('N voorstellen') with ingredient -> product per row, each ticked or not, and one 'Leg vast' button. Text matching first; the model only for doubtful cases, within the daily AI budget. Nothing is saved without 'Leg vast', and existing choices are never overwritten. Jules lays out the review list.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Reading earlier deliveries uses Picnic's delivery summaries and a bounded number of deliveries per call, within the request budget
- [ ] #2 Ingredient names (book and fixed groceries, by pantryKey) without a choice are matched to bought products by normalized text: whole words, Dutch plurals; a single or clearly most-bought candidate is sure
- [ ] #3 Doubtful names (several candidates) go to the model in one call within the AI budget, which may only pick one of the candidates or none; without budget they are offered as doubtful
- [ ] #4 The suggestions are returned, never stored; 'Leg vast' saves only the ticked ones, and never over an existing choice
- [ ] #5 Editor-only endpoints with the kill switch, plain messages, no Picnic key to the client; tests use mocked Picnic and AI answers
<!-- AC:END -->
