---
id: TASK-14
title: Dark theme
status: Done
assignee: []
created_date: '2026-12-12T18:31:00Z'
labels: []
dependencies: []
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
An app-wide dark theme next to the light one. It follows the system preference, with a manual switch. Cooking mode is already dark.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Dark tokens for every colour in the design spec, with WCAG AA contrast
- [x] #2 Follows prefers-color-scheme by default and has a manual switch (licht, donker, systeem) that is remembered
- [x] #3 Print stays light
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Every colour token in `src/styles.css` holds its light and dark value through `light-dark()`. `:root` has `color-scheme: light dark`, so the system preference decides by default.
- `src/lib/theme.ts` stores a manual choice under `recepten.theme` in localStorage and pins it as `data-theme` on `<html>` (sets `color-scheme` to light or dark). It also updates the two `theme-color` metas. Applied in `main.tsx` before the first render.
- The switch (Licht, Donker, Systeem) sits in Beheer under "Weergave", also on the logged-out Beheer screen so every visitor can reach it.
- Dark values all reach WCAG AA on bg, surface and tint (body text 14:1 or more, subtle text 5.3:1 or more, accent 5.9:1 or more, chapter colours 5.5:1 or more). Accent buttons get dark text in dark mode.
- Print and the PDF paper force `color-scheme: light`, so print stays light also with a dark choice. Cooking mode keeps its own dark tokens.
- Review follow-ups (not fixed): a manual choice opposite to the system can flash the system theme for a moment on load, because the theme is set in `main.tsx`; a small inline script in `index.html` would avoid that. The selector `.theme-switch, .manage .theme-switch` is doubled on purpose to beat `.manage section`, but could be simpler. `--color-on-accent` is also used for text on `--color-text` backgrounds (toasts, month days), so its name no longer fits every use.
<!-- SECTION:NOTES:END -->
