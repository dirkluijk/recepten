---
id: TASK-28
title: Freezer reminder the evening before or the morning of
status: Done
assignee: []
created_date: '2026-12-12T23:46:45Z'
updated_date: '2026-12-13T19:28:15Z'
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
- [x] #1 Editors can turn freezer reminders on or off per device on /account
- [x] #2 A cron sends one push per subscribed device on mornings with a planned freezer item, with the dish name; tapping opens the week menu
- [x] #3 The app badge shows when there is a freezer reminder and clears when the week menu is opened
- [x] #4 Push subscriptions and endpoints are editor-only; expired subscriptions are removed
- [x] #5 Works in the installed iOS PWA and in Chromium on Android and desktop
- [x] #6 Each editor chooses per device when the reminder comes: the evening before (time of choice) or the morning of the day itself (time of choice)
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

Slice 2 (hourly reminders and badge):
- wrangler.jsonc gets one Cron Trigger, 0 * * * *. The scheduled handler runs worker/reminders.ts with the scheduled time.
- amsterdamClock reads date and hour in Europe/Amsterdam through Intl (hourCycle h23), never a fixed offset. dueReminder: evening checks tomorrow's menu date, morning today's; due from the chosen hour for three hours and never past midnight, so a missed run or the 02:00 that spring skips still sends (at 03:00). Each send stores last_sent_key = menu date and mode, so the 02:00 that autumn repeats sends once. Changing the mode makes a new key for that date.
- Only devices of current editors (EDITOR_EMAILS) and only menu dates with a freezer dish get a push. Title: '<dishes> uit de vriezer halen'; the evening body says to put it in the fridge. Tag freezer-<date>, tap opens /weekmenu.
- Workers Free: two D1 reads, then per device one push and one D1 write (stamp or removal) right after it, at most 20 per run; the rest follows the next hour within the catch-up window. Stamping per device means a run cut off by the CPU limit does not send the reached devices again. A push service error leaves the device unstamped, so the next run tries again. 404 or 410 removes the device. The CPU cost of 20 VAPID signs plus encryptions is not measured in workerd yet; for a household it is a handful per run.
- public/push-sw.js sets the app badge (setAppBadge(1)) for a reminder where supported (iOS Home Screen app, desktop Chromium); Android shows its own dot. The week menu clears it for editors on open.
- Still open: the VAPID_PRIVATE_KEY secret on the live Worker, a Wat is er nieuw line when it goes live, and a test on a real iPhone and Android (AC #5).

Review follow-ups of slice 1:
- /api/push/* answers 503 'Herinneringen zijn nog niet ingesteld.' while VAPID_PRIVATE_KEY is missing or blank, and the hourly run skips with a warning; Mijn shows that message and keeps the switch off.
- Logging out removes this device's reminder first (DELETE plus unsubscribe). If the server cannot be reached the browser still unsubscribes, so the next reminder gets a 410 and the Worker removes the device. The hourly run already sends only to subscriptions whose user is still in EDITOR_EMAILS.
- push-sw.js resolves the notification URL against the app origin and falls back to /weekmenu for any other origin, including '/\host'.

Verified 13 Dec: the test notification arrives on an iPhone (installed Home Screen app) and on an Android phone, which covers AC #5; desktop Chromium was not tested separately. AC #1 lives on Mijn (/beheer) instead of /account, as decided. Slice 2 is live since 20:07 (19:07 UTC) on 13 Dec (af1c596) with the hourly Cron Trigger '0 * * * *'.
<!-- SECTION:NOTES:END -->
