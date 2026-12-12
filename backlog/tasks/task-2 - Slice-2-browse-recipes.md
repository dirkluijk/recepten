---
id: TASK-2
title: 'Slice 2: browse recipes'
status: Done
assignee: []
created_date: '2026-12-12T15:57:14Z'
updated_date: '2026-12-12T17:37:35Z'
labels:
  - mvp
dependencies:
  - TASK-1
ordinal: 2000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Design direction A (Markt): overview by chapter, search and filters, recipe detail with a servings scaler. Mobile and desktop.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Overview lists recipes grouped by chapter
- [x] #2 Search matches recipe name and ingredient
- [x] #3 Filters for chapter, label, country and Snel/makkelijk can be combined
- [x] #4 Recipe detail shows ingredients by group, steps, notes, labels and country
- [x] #5 Servings scaler recalculates amounts and ranges; free-text amounts stay unchanged
- [x] #6 Layout works on a phone and a laptop; UI text is Dutch
- [x] #7 Component tests and a Playwright test cover search, filter and scaling
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
React Router (declarative) with / and /recept/:slug. Filters and servings live in the URL (q, hoofdstuk, label, mogelijk=nee, land, met, p), so links keep the view. Search matches title and ingredient names, ignoring case and accents. Labels combine with AND, countries with OR, 'possible' labels count unless switched off. Scaling uses the midpoint of a servings range; amounts get kitchen rounding (fractions below 10, whole numbers above, steps of 5 from 100). Deviations from design A: the laptop sidebar uses the same chips as the mobile sheet instead of checkbox lists, the recipe page top bar has no search yet, and the mobile tab bar waits for slice 5 (Nieuw). Fonts are self-hosted via Fontsource for offline use. e2e runs on a separate local state (RECEPTEN_STATE=.wrangler/e2e) so it never overwrites the dev database.

Reworked to Jules' final design spec (design-spec.md, PRV-10): spec tokens, Lucide icons, breakpoints 720/1080, mobile tab bar (Recepten, Zoeken; Nieuw follows with slice 5), laptop sidebar with chapter list and checkboxes, filter sheet with chips and a switch, active filter tokens, 'Alle N' per chapter, segmented servings on desktop and for range recipes, stepper otherwise, unit-aware rounding (g/ml, quarters for pieces and spoons, one decimal otherwise), skeletons, empty, error and not found states. Migration 0003 renames snel to 'Snel & makkelijk', stores Lucide icon names and reorders labels. Still open: search in the recipe top bar submits to the overview; detail actions (Start koken, Delen, Afdrukken) and Nieuw come with their slices.

Decision Dirk (2026-12-12): back to the book's 'Tijdrovend' label. Migration 0005 renames snel to tijdrovend (icon timer, book order) and drops the old snel assignments, which meant the opposite. The filters leave it out of the label chips and offer 'Niet tijdrovend' (switch in the sheet, checkbox in the sidebar, URL niet-tijdrovend=ja) to exclude those recipes. Cards show the vegan and tijdrovend icons.
<!-- SECTION:NOTES:END -->
