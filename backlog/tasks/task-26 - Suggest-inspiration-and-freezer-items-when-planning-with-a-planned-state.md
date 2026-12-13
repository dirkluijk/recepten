---
id: TASK-26
title: Suggest inspiration and freezer items when planning, with a planned state
status: Done
assignee: []
created_date: '2026-12-12T23:37:23Z'
updated_date: '2026-12-13T18:52:43Z'
labels:
  - weekmenu
dependencies: []
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The dish field in Plan volgende week and the day sheet suggests recipes, ideetjes, makkelijk items and freezer items. Planned items show 'gepland'; after the day an ideetje disappears and a freezer count goes down by one. Shape: mission home inspiratie-shape.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Suggestions include recipes, ideetjes, makkelijk items and freezer items, labelled by kind
- [x] #2 On the day with the easy theme, makkelijk items are suggested first
- [x] #3 A planned ideetje or freezer item shows 'gepland' in its list
- [x] #4 After the day has passed, an ideetje is gone from Inspiratie but visible in Wat aten we?, and a freezer count drops by one (removed at 0)
- [x] #5 Removing the dish from the menu before the day restores the item
- [x] #6 An eaten ideetje offers 'Maak er een recept van', opening the editor with the title filled in
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0012 gives menu_dishes a source (idea, easy or freezer) with idea_id or freezer_id (ON DELETE SET NULL), and adds freezer_used (freezer_id, date). The day and week bodies take an optional source per dish; a source that no longer exists is dropped. GET /api/menu/ideas and /api/menu/freezer take the household's today from an x-today header (fallback: today in Europe/Amsterdam), so the URL and the offline copy stay the same, and return planned (first menu date from today on). An idea with a dish before today is left out of Inspiratie; the dish stays in Wat aten we?. Reading the freezer list settles past days first, in one batch: each (item, day) takes one off the count once (an item without a count counts as one) and an item at 0 is removed. Removing a dish before the day therefore changes nothing in the lists. The dish picker suggests up to three freezer items, ideas and easy dishes on an empty field (easy first when the day's theme contains 'makkelijk'; items set aside for one person are left out), and mixes them with recipes while typing, with the kind on the right. The week view shows the kind icon, and under an eaten idea 'Maak er een recept van' to /nieuw?titel=&link= (title and tip prefilled) until a recipe with that title exists. Also in Wat aten we?. Not done: 'Recept · 6 weken' (last eaten) next to recipe options.

From Nora's review: (suggestion) menuToday in worker/app.ts trusts the x-today header and the freezer countdown cannot be undone, so a phone clock set ahead counts down too early; editors only, low risk; could accept only dates within a day of the server's Amsterdam date. (nit) MenuPage calls toRecipeHref twice per dish; compute it once as HistoryPage does.

Branch recept-laatst-gegeten (not on main yet, not reviewed): GET /api/menu/eaten?today= returns the last day before today per recipe slug, and the dish picker shows 'Recept · gisteren / 5 dagen / 6 weken' next to recipes that were eaten before. That was the last open part of the spec.

Recept · gisteren / N dagen / N weken in the dish picker (GET /api/menu/eaten) is on main; Nora's nit (the endpoint in the privacy test) is done.

The last-eaten label in the picker landed in 99e6371 (with a wording fix in 644a924); all ACs done and live since 13 Dec.
<!-- SECTION:NOTES:END -->
