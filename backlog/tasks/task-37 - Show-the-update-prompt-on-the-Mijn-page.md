---
id: TASK-37
title: Show the update prompt on the Mijn page
status: Done
assignee: []
created_date: '2026-12-13T08:34:13Z'
updated_date: '2026-12-13T08:41:51Z'
labels:
  - app
dependencies: []
ordinal: 37000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
UpdatePrompt hides 'Nieuwe versie beschikbaar' on /beheer, because that used to be an editor. /beheer is now the Mijn page, so the prompt should show there, except while a form on that page holds unsaved input (an edited chapter, label, unit or day theme row, a new item being typed, or an AI photo candidate).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The prompt shows on /beheer when nothing is unsaved
- [x] #2 It still waits on /nieuw, recipe editing and cook mode
- [x] #3 It waits while a row or new-item form on /beheer has unsaved input or an AI photo candidate is open
- [x] #4 Covered by tests
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
/beheer is out of the route regex in UpdatePrompt; /nieuw, /recept/:slug/bewerken and /recept/:slug/koken still wait. A small hold store (src/offline/hold.ts, useHoldUpdate/useUpdateHeld) lets a form hold the prompt while it has unsaved input: the chapter, label, unit and day theme rows while changed, the new chapter, label and unit forms while something is typed, and AiPhoto while a candidate is open or a generation runs. The theme switch, account and Wat is er nieuw rows save at once and hold nothing. Tests: UpdatePrompt shows on /beheer and waits while held; ManagePage holds while a chapter row or the new chapter field has input and releases when it is back to saved.

Live in version e33d14e4 (main 2ef475f) on 2026-12-13 09:40 (08:40 UTC); first went out in f38c1bac at 09:38.

Version line (Vera, for checking Mira's phone): the bottom of the Mijn page shows 'Versie <short sha> · <day> <month> <HH:MM>', the build time in Europe/Amsterdam. vite.config.ts sets __APP_VERSION__ (git rev-parse --short HEAD, 'dev' without git) and __BUILD_TIME__ with define; vitest sets fixed values. When an update waits, the line adds 'Nieuwe versie klaar · Vernieuwen', which applies it. Tests: buildLabel in winter and summer time, the line, and the update button.
<!-- SECTION:NOTES:END -->
