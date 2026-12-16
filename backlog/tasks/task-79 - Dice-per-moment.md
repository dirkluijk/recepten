---
id: TASK-79
title: Dice per moment
status: Done
assignee: []
created_date: '2026-12-16T20:05:31Z'
updated_date: '2026-12-16T20:09:41Z'
labels:
  - app
dependencies: []
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Each chapter gets a moment (maaltijd, toetje, drankje, erbij) so that the dice in Inspiratie can pick something for one moment of the day. Dave: the data, the API and the choice per chapter in Mijn. Jules: the card in Inspiratie that rolls for a moment, against this contract. Ideas and easy dishes from the week menu lists count as maaltijd.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Migration 0022 adds chapters.moment (maaltijd, toetje, drankje, erbij) with Hoofdgerechten and Soepen as maaltijd, Desserts as toetje, Dranken as drankje and Sauzen as erbij; new chapters default to maaltijd
- [x] #2 The chapters the app reads carry moment
- [x] #3 Editors choose the moment per chapter in Mijn next to the mode; the API only takes a known moment
- [x] #4 (Jules) The dice card in Inspiratie rolls a recipe for a chosen moment, with ideas and easy dishes as maaltijd
- [x] #5 Tests for the migration, the API and the choice in Mijn, and for the dice card
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Dave's part (2026-12-16): migration 0022 adds chapters.moment TEXT NOT NULL DEFAULT 'maaltijd' with a CHECK on the four moments, and sets Desserts to toetje, Dranken to drankje and Sauzen to erbij by slug (Hoofdgerechten and Soepen keep maaltijd); the live slugs are exactly these five. GET /api/chapters and the Chapter type carry moment. The chapter body takes an optional moment from the four (400 otherwise): a create without it gets maaltijd, an update without it keeps the current one (coalesce), as with the mode. In Mijn > Hoofdstukken each chapter row and the new chapter form have a 'Moment van ...' select next to the mode; a chapter from an older offline copy without moment counts as maaltijd. Tests: chapter list with moments, create default, update, keep on update without moment, refusal of an unknown moment, and the select in Mijn. A full local e2e run had two known flaky tests (tab bar chin, new recipe button), both green on their own (TASK-66).

Review (Nora): ready. Her suggestion is done: momentOf (a chapter without moment counts as maaltijd) moved to src/lib/chapterMoment.ts for the dice card too. Nit noted: the new chapter form only tests the default moment.

Jules's part (2026-12-16): the Verras me card has a Maaltijd, Toetje and Drankje choice that starts at Maaltijd on every visit and is not remembered. Only recipes from chapters of that moment take part (momentOf from src/lib/chapterMoment.ts); ideas and easy dishes only with Maaltijd; erbij never. A moment with nothing to roll shows "Nog geen toetjes in het boek" or "Alle toetjes zijn gepland of net gegeten" with Sluiten. Closing the sheet while Nog eens rolls now keeps it closed (found by the new e2e). On a phone the choice sits under the card title, from 600 px it sits next to Rol. Tests: unit for the selection per moment and never a sauce, e2e at 390 light and 1280 dark with reduced motion, an empty moment and closing during a roll.
<!-- SECTION:NOTES:END -->
