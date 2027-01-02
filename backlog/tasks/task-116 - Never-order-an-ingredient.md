---
id: TASK-116
title: Never order an ingredient
status: In Progress
assignee:
  - '@dave'
created_date: '2027-01-02T14:26:08Z'
updated_date: '2027-01-02T15:53:10Z'
labels:
  - weekmenu
  - api
  - picnic
dependencies: []
ordinal: 116000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Next to on the list and the fixed pantry, a third state per ingredient name: never order. Such an ingredient is not on the shopping list, not in 'Even checken' and not in the Picnic proposal. Fill it once with the herbs, spices, oil and vinegar of the current fixed pantry (list for Dirk first). Dogfooding round Dirk and Mira.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An ingredient name can be set to never order, through the API (editors only); setting the pantry flag or never order replaces the other
- [x] #2 A never-order ingredient is left off the shopping list, 'Even checken' and the Picnic preview
- [x] #3 A one-off fill with the herbs, spices, oil and vinegar from the current fixed pantry, from a list Dirk checks in the app
- [x] #4 Tests for the list, the check chips and the preview
- [ ] #5 The line sheet and Mijn set and show it (UI: Jules)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Server part (Dave). Migration 0043 adds shopping_pantry.state ('pantry' or 'never', default pantry): one row per name, so a name is on the list (no row), in the pantry, or never ordered. PUT /api/menu/shopping/pantry takes {name, state: list|pantry|never} next to the old {name, pantry} (true is pantry, false is list; it also takes a name off never); the answer has key, pantry and state. GET /api/menu/shopping/pantry lists only the pantry names; GET /api/menu/shopping/never the never ones. ShoppingLine.never (optional in the TS type, always sent) and ShoppingList.never: the week's never-ordered lines, left out of lines and check, so the UI can show them apart and put them back. The Picnic preview and add only take list lines, so never-ordered ones are out of both. A fixed grocery stays on the list when its name is never ordered (it was set on purpose). The one-off fill (AC3) follows after the deploy: list in the mission folder, nooit-bestellen.md, applied through setPantry.

Nora's review (371899f): ready. Her suggestion and nits taken along: the preview test checks the reason the add fails, eieren is reset in afterEach, the comment on fixed groceries sits at the fixed branch. Migration renumbered to 0043 on the merge (0041 and 0042 went to TASK-117 and TASK-115).

Production, 2 Jan 16:53 (15:53 UTC): the 36 names in nooit-bestellen.md (mission folder; herbs, spices, oil, vinegar from the fixed pantry) set to never with setPantry through the same one-off script, after a read-only run showed all 36 in the pantry. Dirk checks them in the app.
<!-- SECTION:NOTES:END -->
