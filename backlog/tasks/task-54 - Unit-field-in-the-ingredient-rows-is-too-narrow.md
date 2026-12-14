---
id: TASK-54
title: Unit field in the ingredient rows is too narrow
status: Done
assignee: []
created_date: '2026-12-14T10:05:00Z'
labels:
  - bug
  - ui
dependencies: []
ordinal: 54000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In Recept bewerken the unit field of an ingredient row cuts off units such as gram, blokje or bos, while the amount field next to it is much wider than an amount needs. Seen in a window of about 540px, dark theme.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The amount field is narrower but still shows amounts like 1000 or 1½ in full
- [x] #2 The longest unit in the units list (name and plural) shows in full in the unit field, at 390px and on desktop, light and dark
- [x] #3 Only CSS and layout change; the name field gives up a little width
- [x] #4 A browser test checks that the longest unit and a four digit amount are not cut off
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- The ingredient row had a 96px amount and a 60px unit column, so with 12px padding the unit field showed about four letters. Now the amount is 84px and the unit 108px, both with 8px side padding. That fits 1000, 1½, 500-750 and 1½-2, and units up to ten letters (theelepels); the longest in the units list today is stengels or blaadjes.
- Below 480px the row stacks: amount, unit and remove on the first line, the name and the note each full width under it. Otherwise the name would shrink to about 80px on a 390px phone. From 480px up the row keeps its four columns.
- Only CSS. `e2e/ingredient-row.spec.ts` takes the longest name or plural from `/api/units`, builds an ingredient row with the real stylesheet on a public page (the editor needs a login) and checks `scrollWidth <= clientWidth` for 1000 and that unit at 390px and 1280px, on desktop and mobile Chromium. It failed on the old widths.
- Checked in the editor at 390px (light and dark), 540px dark and 1280px light, also with the datalist arrow showing on focus. Screenshots in the mission home under design/unit-width.
- Review suggestion (not changed): unit names may be up to 20 characters (`shared/schema.ts`), the column fits about ten letters. A longer unit added later in Mijn > Eenheden would be cut off again; the e2e test only sees the units in its own test data.
<!-- SECTION:NOTES:END -->
