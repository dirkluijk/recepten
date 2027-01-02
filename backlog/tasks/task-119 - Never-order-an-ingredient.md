---
id: TASK-119
title: Never order an ingredient
status: To Do
assignee:
  - '@dave'
created_date: '2027-01-02T14:26:08Z'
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
- [ ] #1 An ingredient name can be set to never order, through the API (editors only); setting the pantry flag or never order replaces the other
- [ ] #2 A never-order ingredient is left off the shopping list, 'Even checken' and the Picnic preview
- [ ] #3 A one-off fill with the herbs, spices, oil and vinegar from the current fixed pantry, from a list Dirk checks in the app
- [ ] #4 Tests for the list, the check chips and the preview
- [ ] #5 The line sheet and Mijn set and show it (UI: Jules)
<!-- AC:END -->
