---
id: TASK-75
title: Cooking timer in cook mode
status: To Do
assignee: []
created_date: '2026-12-16T09:00:00Z'
labels:
  - cook
  - ui
dependencies: []
priority: low
ordinal: 75000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Nice to have. When a step mentions a time ("zet 20-25 minuten in de oven"), cook mode shows it as a tappable chip that starts a timer. Running timers stay visible while you move between steps, and alert when they end.

The design and the open choices are in `timer-design.md` in the mission home, with sketches in `design/timer/`. The platform limits (background timers, notifications, sound, vibration and Wake Lock in the PWA on Android and iOS) are in `timer-platform.md` in the mission home. Both files live outside the repo.

Two parts:

1. In-app timer, UI only: recognise times in the step text, start a timer with a tap, a timer bar that stays across steps, a sheet with pause, +1 min and stop, an alert card with sound while the app is open, deadlines stored locally so a reload or a locked screen loses nothing, and a small pill outside cook mode.
2. Push through the server as a fallback for a hidden app or a locked screen: store timer deadlines per device, run the scheduled job every minute instead of every hour, send a visible push through the existing service worker with a timer id and a short TTL, and drop stale pushes. Best effort, not an exact alarm. Needs a review by Nora.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Dirk has not chosen yet between the options in `timer-design.md` (ranges, starting, controls, background alert, number of timers, waiting times, a timer without a time in the text, sound). A reaction from Mira may follow and can change the choices. Do not start before Dirk picks.
<!-- SECTION:NOTES:END -->
