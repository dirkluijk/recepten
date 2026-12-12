---
id: TASK-7
title: 'Slice 7: cooking mode'
status: Done
assignee: []
created_date: '2026-12-12T15:57:15Z'
updated_date: '2026-12-12T19:07:23Z'
labels:
  - mvp
dependencies:
  - TASK-2
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Design direction B (Avond): dark, one step per screen, large text.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Cooking mode shows one step per screen with large text in a dark theme
- [x] #2 Ingredients and steps can be ticked off and stay ticked while the page is open
- [x] #3 The screen stays on via the Wake Lock API where supported
- [x] #4 Cooking mode works offline for cached recipes
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Route /recept/:slug/koken, reached with 'Start koken' on the recipe page; ?p carries the servings and the start screen can change them. Dark theme with the design spec's --cook-* tokens on every breakpoint (step text capped at 760 px). Start screen 'Zet klaar' with every ingredient to tick, then one step per screen with progress segments, '3 van 5', 'Nodig in deze stap' (ingredients named in the step, plural and singular alike, or a whole group when the step names it, such as 'de marinade'), a list-checks sheet with all ingredients, and Vorige/Volgende buttons (72 px), swipe left/right, arrow keys and Escape. The last step says Klaar, clears the progress and returns to the recipe. Ticks and the current step are kept per recipe in localStorage for 12 hours. Wake Lock: requested when cooking mode opens, again on visibilitychange, released on close; 'Scherm blijft aan' or a sun icon only shows while the lock is held. Works offline through the app shell and cached recipes (e2e with the network off, including a reload).

Wake Lock verified by Dirk on his iPhone on 2026-12-12: the sun icon shows and the screen stays on in cooking mode.
<!-- SECTION:NOTES:END -->
