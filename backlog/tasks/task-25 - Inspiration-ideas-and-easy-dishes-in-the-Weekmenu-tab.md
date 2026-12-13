---
id: TASK-25
title: 'Inspiration: ideas and easy dishes in the Weekmenu tab'
status: Done
assignee: []
created_date: '2026-12-12T23:37:23Z'
updated_date: '2026-12-13T00:26:17Z'
labels:
  - weekmenu
dependencies: []
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Private lists in a new Inspiratie segment of the Weekmenu tab (segments Week, Inspiratie, Vriezer). Ideetjes are one-off free-text dishes with an optional link; Makkelijk is a standing list of easy dishes without a recipe. Shape: mission home inspiratie-shape.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The Weekmenu tab has segments Week, Inspiratie and Vriezer
- [x] #2 Editors can add, edit and remove ideetjes (text, optional http(s) link) and makkelijk items
- [x] #3 Only signed-in editors can read or change the lists; anonymous requests get 401
- [x] #4 The lists are readable offline and the cache is cleared on sign-out
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0011 adds menu_ideas (kind idea or easy, text, optional http(s) url). API under /api/menu/ideas (GET, POST with kind and 1 to 100 items, PUT /:id, DELETE /:id), so the host, editor session and Origin checks of /api/menu apply and responses are private, no-store. /weekmenu/inspiratie shows Ideetjes and Makkelijk with a quick add field (Enter adds and keeps focus) and Plak een lijst: one item per line, Keep and list prefixes and numbering stripped, a URL becomes the link, duplicates of the list skipped, all lines in one POST. Tapping a row opens a sheet to edit or remove. MenuTabs (Week, Inspiratie, Vriezer) sit under the Weekmenu title. The service worker keeps GET /api/menu/ideas in the menu cache (NetworkFirst); the page reads the list again after each change so the offline copy is fresh, and logging out deletes the cache. The planned chip, suggestions and Maak er een recept van are TASK-26.

Open from Nora's review (suggestions): the freezer stepper sends absolute counts without serialising, so fast taps can arrive out of order; parseIdeaLines throws on a line that is only an invalid URL such as http://[ (PasteSheet renders it); MenuLogin always returns to /weekmenu, also from Inspiratie or Vriezer.

Nora's suggestions are done since then: freezer counts are saved one after the other per item and a reload leaves the counts on screen alone while saves are underway; a line whose link is not a real address stays text; logging in from Inspiratie or Vriezer returns there.
<!-- SECTION:NOTES:END -->
