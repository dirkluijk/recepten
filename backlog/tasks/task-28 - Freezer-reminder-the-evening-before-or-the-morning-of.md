---
id: TASK-28
title: Freezer reminder the evening before or the morning of
status: In Progress
assignee: []
created_date: '2026-12-12T23:46:45Z'
updated_date: '2026-12-13T18:52:43Z'
labels:
  - weekmenu
dependencies: []
ordinal: 28000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
When today's (or tomorrow's) menu has a freezer item, send a push notification in the morning (for example 'Zalm uit de vriezer halen') to editors who turned reminders on, and set the app badge. Web Push from the Worker with a Cron Trigger and VAPID keys; subscriptions stored per editor. Research: mission home push-reminders.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Editors can turn freezer reminders on or off per device on /account
- [ ] #2 A cron sends one push per subscribed device on mornings with a planned freezer item, with the dish name; tapping opens the week menu
- [ ] #3 The app badge shows when there is a freezer reminder and clears when the week menu is opened
- [ ] #4 Push subscriptions and endpoints are editor-only; expired subscriptions are removed
- [ ] #5 Works in the installed iOS PWA and in Chromium on Android and desktop
- [ ] #6 Each editor chooses per device when the reminder comes: the evening before (time of choice) or the morning of the day itself (time of choice)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Dirk 13 Dec: reminder time in whole hours (hourly cron), default the evening before at 20:00. Built by Dave · push in two slices.
<!-- SECTION:NOTES:END -->
