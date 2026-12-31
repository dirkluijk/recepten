---
id: TASK-104
title: Naar Picnic bar covers the list at medium widths
status: Done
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
- [x] #1 At every width all content of the shopping list stays reachable and readable above the Naar Picnic bar, or the button sits inline
- [x] #2 e2e at 1000 px in light and dark checks that nothing of the list is covered by the bar
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
From 720 px the tab bar is gone, but the bar still floated at the tab bar's height, and the list had too little room below for it. Between 720 and 1079 px the bar now sits on the bottom edge (with the safe area) and the list keeps 84 px below its last line; from 1080 px the button stays in the side column as before. e2e at 1000 px light and dark scrolls to the end and checks that no line, chip or the Even checken hint lies under the bar (it failed before the fix).
<!-- SECTION:NOTES:END -->
