---
id: TASK-34
title: Dish picker in the week menu opens below the field and needs scrolling
status: Done
assignee: []
created_date: '2026-12-13T00:44:20Z'
updated_date: '2026-12-13T08:15:40Z'
labels: []
dependencies: []
ordinal: 33000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
When adding a dish to the week menu (plan next week and the day sheet), the suggestion dropdown opens below the input on both desktop and mobile, so you have to scroll down to see it. It should open upwards (or flip) when there is not enough room below, and stay inside the viewport, also with the mobile keyboard open. Reported by Dirk on 2026-12-13.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The dropdown flips above the field when there is not enough room below
- [x] #2 It stays fully visible without scrolling on desktop and mobile, including with the iOS keyboard open
- [x] #3 Covered by a test or e2e check
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The picker measures where its list fits: placeOptions() opens it below the field when it fits, otherwise on the side with the most room, and caps its height to that room so the list scrolls instead of the page. The visible area is the visual viewport (on iOS the part above the keyboard), cut down by every scrolling ancestor, such as the day sheet with overflow-y auto, which clipped the list before. It measures again on visualViewport resize and scroll, window resize and any scroll. Tests: unit tests for placeOptions (below, flip above, stay below when below has most room, the area above a keyboard) and for the flip in the component; the week menu e2e opens the day sheet on a 390x520 screen and checks the list stays inside the viewport and the sheet (it ran to 699px on a 520px screen before the fix). The iOS keyboard itself is not emulated in e2e; it is covered through the visualViewport area in the unit test.

Live in version ad2d8ab3 (main 878a7f7) on 2026-12-13 09:15 (08:15 UTC).
<!-- SECTION:NOTES:END -->
