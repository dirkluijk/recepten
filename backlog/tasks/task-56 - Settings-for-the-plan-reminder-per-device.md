---
id: TASK-56
title: Settings for the plan reminder per device
status: Done
assignee: []
created_date: '2026-12-14T11:02:50Z'
updated_date: '2026-12-15T16:11:59Z'
labels:
  - weekmenu
dependencies: []
ordinal: 56000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On Mijn > Meldingen each device can turn the 'Plan volgende week' reminder on or off and choose its moment (weekday and whole hour, default Wednesday 09:00), next to and independent of the freezer reminder. The server stores the choice per push subscription and the hourly cron respects it; one plan reminder per device per week stays. Follow-up of TASK-49.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 On Mijn > Meldingen the freezer reminder and the plan reminder each have their own switch per device; turning the last one off removes the device's subscription
- [x] #2 The plan reminder's weekday and hour can be chosen per device, default Wednesday 09:00
- [x] #3 The hourly cron sends the plan reminder on the chosen weekday from the chosen hour in Europe/Amsterdam time, at most once per device per week
- [x] #4 Devices subscribed before this change keep both reminders on at their current times; older app versions keep working
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Migration 0018 adds freezer_on, plan_on (0 or 1, default 1), plan_weekday (ISO 1 to 7, default 3) and plan_hour (0 to 23, default 9) to push_subscriptions. Existing devices keep both reminders on, the plan reminder on Wednesday 09:00 as in TASK-49.
- PUT /api/push/devices takes optional freezerOn, planOn, planWeekday and planHour; a field left out keeps the stored value (COALESCE in the upsert), so app versions from before this change cannot switch anything off. PUT and POST devices/find return all six settings.
- worker/reminders.ts only looks at devices with freezer_on = 1. worker/plan-reminders.ts selects devices with plan_on = 1 on today's ISO weekday and checks duePlanWeek per device: from the chosen hour for three hours on the Dutch clock, never past midnight. A 02:00 that spring skips sends at 03:00; the repeated autumn hour is due twice and the claim on plan_sent_week keeps it to one push. All devices due in one run share today, so next week is read once.
- Mijn > Meldingen: a Vriezerherinnering section (switch, evening or morning, hour) and a Plan volgende week section (switch, Dag, Om), plus Stuur testmelding while either is on. The first switch on asks for permission and subscribes in the tap; turning the last one off unsubscribes and removes the device.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Each device now has its own switch for the freezer reminder and for 'Plan volgende week' on Mijn > Meldingen, and chooses the plan reminder's weekday and hour (default Wednesday 09:00). Migration 0018 stores the settings per push subscription with defaults that keep existing devices as they were; the API fields are optional so older app versions keep working. The hourly cron respects the switches and sends the plan reminder at each device's own moment in Europe/Amsterdam time, still once per device per week. Reviewed by Nora (ready, light); live on main since 73b237f on 14 Dec with migration 0018 applied by CI.
<!-- SECTION:FINAL_SUMMARY:END -->
