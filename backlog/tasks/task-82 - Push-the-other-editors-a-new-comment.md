---
id: TASK-82
title: Push the other editors a new comment
status: In Progress
assignee: []
created_date: '2026-12-16T21:58:21Z'
updated_date: '2026-12-17T08:28:57Z'
labels:
  - app
dependencies: []
ordinal: 82000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
When an editor writes a comment on a recipe (TASK-81), the other editors get a push on their devices, never the writer. It reuses the push subscriptions and web push of TASK-28 and TASK-56. Each device has a switch in Mijn > Meldingen, on by default, also for devices that already have a subscription.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A new comment pushes to every device of the other editors whose switch is on, never to the writer's devices
- [x] #2 The switch per device is on by default, also for existing subscriptions
- [x] #3 The notice says '<voornaam> schreef bij <recepttitel>' with the reaction and the first 80 characters of the text, and a tap opens the recipe at its comments
- [x] #4 A failing or missing push never breaks saving the comment
- [x] #5 Tests for who gets it and who not, a switch that is off and the writer
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Server part on branch task-comment-push (2026-12-16 evening, not on main): migration 0024 adds push_subscriptions.comments_on (default 1, so existing devices are on). A new comment calls notifyNewComment through waitUntil after the 201: it looks up the recipe title and the writer's first name, and pushes 'Sam schreef bij Linzencurry' with the reaction and up to 80 characters of the text (with an ellipsis) to every device whose user is not the writer and whose comments_on is 1; devices the push service no longer knows are removed; without the VAPID key or on any error nothing happens to the comment. The notice opens /recept/<slug>#opmerkingen and the comments section has id 'opmerkingen'. The device settings (PUT /api/push/devices, find) carry commentsOn, optional so older apps keep the stored value. Tests: recipients (other editors only, switch off left out, old devices on), the notice text, and a comment that saves with a device and without VAPID key. Still to do: the switch in Mijn > Meldingen (src/pages/ManageReminders.tsx, src/push/device.ts defaultSettings), and a check that the service worker scrolls to #opmerkingen on a tap; then Nora.

Client part (2026-12-17): Mijn > Meldingen has a section 'Nieuwe opmerkingen' with a switch per device. It reads a missing commentsOn as on; turning it on alone on a device without reminders subscribes with only comments on; the device is removed only when freezer, plan and comments are all off. Tap: the service worker already opens or navigates to the url with its hash; RecipeComments scrolls its section into view once, after the log has loaded, when the hash is #opmerkingen, because the section appears too late for a reliable jump by the browser (Chromium manages on its own, so the e2e check that the section is in the viewport after /recept/<slug>#opmerkingen guards against regressions but does not prove the fix; the unit test does). Tests: three for the switch, two for the scroll.

Full review (Nora) on 3e3dacd..9bbb89d: not ready, one belangrijk: commentRecipients did not check that the recipient is still an editor, unlike the reminders. Fixed: it joins the user and filters with isEditor, with the test 'skips the devices of someone who is no longer an editor'. Nits, not fixed: RecipeComments.test.tsx overrides Element.prototype.scrollIntoView without restoring it; the doc comments of ManageReminders and ReminderSettings name only the freezer and plan reminders.
<!-- SECTION:NOTES:END -->
