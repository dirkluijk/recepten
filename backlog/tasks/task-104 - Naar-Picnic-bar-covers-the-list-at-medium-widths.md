---
id: TASK-104
title: Naar Picnic bar covers the list at medium widths
status: To Do
assignee:
  - '@jules'
created_date: '2026-12-31T22:34:35Z'
labels:
  - weekmenu
  - ui
dependencies: []
ordinal: 104000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dirk's screenshot (31 Dec): a desktop window about 1000 px wide, Boodschappen in dark. The top navigation shows, but the list is one column. The floating 'Naar Picnic · 17' bar lies over the content: it covers half of the last fixed grocery, and the hint of Even checken ('Uit de vaste voorraad…') falls behind it. Likely the phone bar applies here while the desktop layout (the button beside the list) starts only at 1080 px, and the list has no room at the bottom for the bar where the tab bar is gone.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 At every width all content of the shopping list stays reachable and readable above the Naar Picnic bar, or the button sits inline
- [ ] #2 e2e at 1000 px in light and dark checks that nothing of the list is covered by the bar
<!-- AC:END -->
