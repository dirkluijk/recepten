---
id: TASK-102
title: Nudge towards Wat is er nieuw and a curated changelog for 22 to 31 December
status: In Progress
assignee:
  - '@jules'
created_date: '2026-12-31T21:02:20Z'
updated_date: '2026-12-31T21:06:54Z'
labels:
  - app
dependencies: []
ordinal: 101000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Mira starts dogfooding and Wat is er nieuw is her starting point (Vera, 31 Dec, for Dirk). A stronger nudge on the phone, and a changelog for the last days that reads well for someone who has not seen anything yet.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The Mijn tab in the tab bar shows a dot for editors while there is unread news; the row in Mijn keeps its dot
- [ ] #2 A quiet card 'Nieuw: boodschappen en Picnic · Bekijk' on top of the book and the week menu for editors, while there is unread news of the last 7 days; it goes away after opening the news or closing the card, and stays away
- [ ] #3 Light and dark, 390 and 1280, no motion with reduced motion
- [ ] #4 The changelog of 22 to 31 December bundles the lines per feature (shopping list; Picnic; make or buy) and drops pure fixes and internal changes; older days stay as they are; warm, short, Dutch, no names but Mira
- [ ] #5 Tests for the dot, the card and its once-only behaviour
- [ ] #6 A once-only welcome card on top of the shopping list per device: how the list comes about (week menu, fixed groceries, fixed stock), Naar Picnic, and Kies nu when Picnic is linked; Begrepen closes it for good (localStorage); light and dark
<!-- AC:END -->
