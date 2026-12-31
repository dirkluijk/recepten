---
id: TASK-94
title: Shopping category per ingredient name in the API
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T15:58:18Z'
updated_date: '2026-12-31T16:28:58Z'
labels:
  - weekmenu
dependencies: []
ordinal: 94000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Data side of the grouping per kind of product (Vera, 31 Dec; Jules' TASK-93 builds the UI on it). Each line of the week's shopping list gets a category key: produce, dairy, protein, pantry, frozen or other. The category is a household setting per normalized ingredient name (the pantry key, without what is between brackets), with a starting mapping for common names; unknown names are other. Editors change it from the list (Jules' 'Meer over' sheet). Fixed groceries get the category of their name.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every shopping line (recipe lines, pantry lines and fixed groceries) has a category: produce, dairy, protein, pantry, frozen or other
- [x] #2 The category is stored per normalized ingredient name for the household, starts from a mapping of common names, and unknown names are other
- [x] #3 An editor changes the category of a name through an editor-only endpoint; it applies to every week and every line with that name
- [x] #4 The keys are one shared constant, in the display order, so the UI can use them
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0029 adds shopping_categories (key = pantry key: lower case, no brackets; category checked against the six keys), seeded with a starting mapping of common names; a name without a row is 'other'. ShoppingLine gets category (recipe lines, pantry lines and fixed groceries, by name). PUT /api/menu/shopping/categories {name, category} (editor-only, under /api/menu) upserts it for the household, for every week and every line with that name ('Spinazie (diepvries)' follows 'spinazie'). shoppingCategories in shared/schema.ts holds the keys in display order (produce, dairy, protein, pantry, frozen, other); labels are Jules' in the UI (TASK-93).

The name normalization (shoppingName, pantryKey) moved to shared/shopping.ts (Vera), so the app can use the same keys.

Nora's review (ready): her suggestion and nit taken along on Vera's request: the mapping test now checks a truly unknown name ('water') is other, and the tests put the starting mapping of shopping_categories back before each test.

Live 31 Dec 17:28 (16:28 UTC) as 9a6f2eb (run 52998901429), migration 0029_shopping_category applied.
<!-- SECTION:NOTES:END -->
