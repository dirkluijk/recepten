---
id: TASK-52
title: Planner day cards overflow on a narrow phone
status: Done
assignee: []
created_date: '2026-12-14T09:37:11Z'
updated_date: '2026-12-14T09:40:52Z'
labels:
  - app
dependencies: []
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Reported by Dirk on 2026-12-14 (iOS, dark, iPhone about 390px wide): in 'Plan volgende week' the day cards are empty and tall, and their content (presence chips, guest stepper, dish field) stands to the right of the card and of the screen. The save bar shows the same.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each day card's content stays inside the card on a 390px phone, light and dark
- [x] #2 The page does not scroll sideways
- [x] #3 The week menu page's look from 0684c24 is unchanged
- [x] #4 A regression test checks it in Chromium and WebKit
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause: the day card is a fieldset whose legend floats (float left, width 100%) so it sits inside the card. The day editor below it is a flex container, and a flex container starts a new block formatting context, which places itself beside a float instead of below it. With the legend taking the full width, the editor ended up to the right of the card: empty, tall cards with the chips, guest stepper and dish field outside them and outside the screen (the page scrolled sideways to 498px on a 390px screen). It reproduces in Chromium as well as WebKit, and it is older than 0684c24: the CSS of f407f9f and 9898c65 fails the same test; the float legend dates from the planner itself (1bc2c95). Fix: .plan-day > .day-editor clears the legend, and .plan-day gets min-inline-size 0 so a fieldset never grows to its content's min-content width. The week menu page (0684c24) is untouched. Regression test in e2e/auth.spec.ts: an editor opens the planner on a 390px screen in Chromium, then in WebKit with the iPhone 13 profile in light and dark (the session is carried over from Chromium, which can emulate a passkey); every input, button and day editor stays inside its card and the save bar, and the page does not scroll sideways. Changelog line under 2026-12-14.

Two tests that broke on this date are fixed on the way: WhatsNew assumed the newest day has at least two lines (it now marks all but one as seen), and the week menu privacy test failed when an earlier test had stamped the recipe's updatedAt with 2026-12-14 (it now leaves updatedAt out before looking for the menu date).

Correction after the rebase: main had already fixed both date-bound tests in its own way (a menu day in 2031, and the seen count from the newest day), so this change keeps main's versions.
<!-- SECTION:NOTES:END -->
