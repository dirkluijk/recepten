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

Slice 1 (subscriptions, settings on Mijn, test notification):
- Migration 0014 adds push_subscriptions: one row per device (unique endpoint) with the editor's user id, p256dh and auth keys, mode (evening or morning), hour (0 to 23, Europe/Amsterdam), created_at, last_sent_at and last_sent_key for the dedup of slice 2.
- Editor-only /api/push routes behind the same host check, origin check and private no-store headers as /api/menu: GET key, PUT devices, POST devices/find, DELETE devices, POST devices/test. Endpoints only travel in bodies and must be https on FCM, Apple, Mozilla or Windows push hosts. Every lookup is scoped to the signed-in editor; a device subscribed again by another editor moves over. At most ten devices per editor; the oldest goes.
- worker/push.ts signs with VAPID and encrypts (aes128gcm) through @block65/webcrypto-web-push 2.0.0; the VAPID subject is https://APP_HOST. A 404 or 410 from the push service removes the device.
- VAPID_PUBLIC_KEY is a var in wrangler.jsonc; VAPID_PRIVATE_KEY must be set as a Wrangler secret before deploy (not set yet). .dev.vars.example and the worker tests use a throwaway pair.
- The generated service worker imports public/push-sw.js: every push shows a notification (Safari revokes permission otherwise), a tap focuses the app or opens /weekmenu, and only app paths are followed.
- Mijn gets a Vriezerherinnering section: switch per device (default the evening before at 20:00), evening or morning, hour picker in whole hours, Stuur testmelding. Notification.requestPermission runs first in the tap handler; the VAPID key is fetched on load for that. Switching the moment moves a default hour along (20:00 to 07:00) and keeps a chosen one. iPhone in the browser, unsupported browsers and blocked notifications get a short explanation.
<!-- SECTION:NOTES:END -->
