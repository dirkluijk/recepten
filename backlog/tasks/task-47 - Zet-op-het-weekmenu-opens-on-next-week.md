---
id: TASK-47
title: Zet op het weekmenu opens on next week
status: Done
assignee: []
created_date: '2026-12-14T09:26:59Z'
updated_date: '2026-12-14T09:27:49Z'
labels:
  - weekmenu
dependencies: []
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The sheet of 'Zet op het weekmenu' on a recipe page opens on Volgende week by default, always, also on Monday: this week is nearly always planned already. Deze week stays one tap away. The Weekmenu page itself keeps opening on Deze week. UI only.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The sheet opens with Volgende week selected and its days
- [x] #2 Deze week is one tap away
- [x] #3 The Weekmenu page still opens on Deze week
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
AddToMenuSheet starts on addWeeks(thisWeek, 1); the Weekmenu page is unchanged. Tests for the sheet that switched to next week now switch to this week instead; the e2e check of today's dishes taps Deze week first.
<!-- SECTION:NOTES:END -->
