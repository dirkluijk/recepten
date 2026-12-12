---
id: TASK-1
title: 'Slice 1: data model and read API'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:14Z'
labels:
  - mvp
dependencies: []
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
D1 schema for recipes and public read endpoints. Uses fake fixture data only; real recipes stay out of the repo.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 D1 migration creates tables for recipes, chapters, labels (including a 'possible' variant), ingredient groups, structured ingredients, steps, notes, country and a photo reference
- [ ] #2 Ingredients support an amount or amount range, a unit, a name, an optional group and a free-text fallback
- [ ] #3 Servings support a range (for example 2-3)
- [ ] #4 Public GET endpoints list chapters, labels and recipes and return one recipe with all its parts
- [ ] #5 Fixture data is fake and committed only as test or seed fixtures
- [ ] #6 Worker tests cover the endpoints against a migrated local D1
<!-- AC:END -->
