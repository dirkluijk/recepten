---
id: TASK-1
title: 'Slice 1: data model and read API'
status: Done
assignee: []
created_date: '2026-12-12T15:57:14Z'
updated_date: '2026-12-12T17:37:35Z'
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
- [x] #1 D1 migration creates tables for recipes, chapters, labels (including a 'possible' variant), ingredient groups, structured ingredients, steps, notes, country and a photo reference
- [x] #2 Ingredients support an amount or amount range, a unit, a name, an optional group and a free-text fallback
- [x] #3 Servings support a range (for example 2-3)
- [x] #4 Public GET endpoints list chapters, labels and recipes and return one recipe with all its parts
- [x] #5 Fixture data is fake and committed only as test or seed fixtures
- [x] #6 Worker tests cover the endpoints against a migrated local D1
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Hono router in worker/app.ts. Ingredients have an optional note ("in blik") next to unit and name; a missing amount means free text. Country is an ISO 3166 alpha-2 code; the app derives name and flag. Chapters and the six labels (Tijdrovend replaced by snel, Snel/makkelijk) are seeded in migration 0002. insertRecipe writes everything in one D1 batch, so a bad label or chapter rolls the whole recipe back. npm run db:seed loads fixtures/recipes.ts into local D1 via getPlatformProxy.

Later: migration 0005 turned the quick label back into the book's 'Tijdrovend' (slug tijdrovend).
<!-- SECTION:NOTES:END -->
