---
id: TASK-49
title: Push reminder on Wednesday to plan next week
status: Done
assignee: []
created_date: '2026-12-14T09:27:49Z'
updated_date: '2026-12-14T11:06:27Z'
labels:
  - weekmenu
dependencies: []
ordinal: 49000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On Wednesday around 09:00 Dutch time, send a push 'Plan volgende week' to every editor device with push on, but only when next week is not fully planned yet: the same condition as the 'Plan volgende week' bar in the week menu (fewer than 7 planned days, where a day counts when it has a dish or nobody is home). Reuses the hourly Cron Trigger and push_subscriptions of TASK-28. One push per device per week, also when the cron runs twice. Tapping opens the week menu on Volgende week. No setting yet to turn it off or choose the time; see the follow-up in the notes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 On Wednesday from 09:00 Europe/Amsterdam time (CET and CEST), editor devices with push on get 'Plan volgende week' when next week has fewer than 7 planned days
- [x] #2 The planned-days rule is shared with the 'Plan volgende week' bar, so both always agree
- [x] #3 Each device gets at most one plan reminder per week, also when the cron runs twice or concurrently
- [x] #4 Tapping the notification opens the week menu on next week
- [x] #5 Devices of people who are no longer editors get nothing; devices the push service no longer knows are removed
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- shared/plan.ts holds eaters, nobodyHome and plannedDays; the week menu's plan bar and the Worker both use plannedDays, so they agree. A week needs planning when fewer than 7 days have a dish or nobody home.
- worker/plan-reminders.ts runs in the hourly Cron Trigger of TASK-28, after the freezer reminders. Due on Wednesday from 09:00 Europe/Amsterdam (amsterdamClock, Intl) for three hours, so a missed run still sends; clock changes fall on Sundays, so Wednesday 09:00 always exists once.
- Goes to every subscription whose user is in EDITOR_EMAILS, whatever its freezer mode or hour. Notice: 'Plan volgende week', body '<n> van 7 dagen gepland.' or 'Er staat nog niets op het weekmenu.', url /weekmenu?week=<next ISO week>, tag plan-<week>, no badge.
- Migration 0015 adds push_subscriptions.plan_sent_week. Each device is claimed with a conditional UPDATE ... RETURNING before its push, so repeated or overlapping runs send once per week. A push service error sets the claim back to NULL so the next hour retries; 404 or 410 removes the device. Without VAPID_PRIVATE_KEY nothing runs.
- Workers Free: one read of the devices, three for next week's menu (getWeek), then per device a claim and a push, at most 6 per run. The freezer cap went from 20 to 12 so both fit in one run of 50 subrequests.
- After review: the plan cap is 6 per run, so a run where every push fails or is gone stays at 48 subrequests (freezer 2 + 2 x 12, plan 4 + 3 x 6). The freezer and plan runs each get their own waitUntil, so an error in one never skips the other.
- Follow-up: a setting on Mijn to turn the plan reminder off and to choose the day and time per device (not built yet).

Done: the only open point, a per-device setting to turn the plan reminder off and choose its moment, is TASK-56.
<!-- SECTION:NOTES:END -->
