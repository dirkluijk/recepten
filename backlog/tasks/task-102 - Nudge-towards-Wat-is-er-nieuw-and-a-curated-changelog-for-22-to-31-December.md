---
id: TASK-102
title: Nudge towards Wat is er nieuw and a curated changelog for 22 to 31 December
status: Done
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
- [x] #1 The Mijn tab in the tab bar shows a dot for editors while there is unread news; the row in Mijn keeps its dot
- [x] #2 A quiet card 'Nieuw: boodschappen en Picnic · Bekijk' on top of the book and the week menu for editors, while there is unread news of the last 7 days; it goes away after opening the news or closing the card, and stays away
- [x] #3 Light and dark, 390 and 1280, no motion with reduced motion
- [x] #4 The changelog of 22 to 31 December bundles the lines per feature (shopping list; Picnic; make or buy) and drops pure fixes and internal changes; older days stay as they are; warm, short, Dutch, no names but Mira
- [x] #5 Tests for the dot, the card and its once-only behaviour
- [x] #6 A once-only welcome card on top of the shopping list per device: how the list comes about (week menu, fixed groceries, fixed stock), Naar Picnic, and Kies nu when Picnic is linked; Begrepen closes it for good (localStorage); light and dark
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- UI and text only. Vera: no Nora review needed (her subagent was out of quota twice).
- Dot: `AvatarDot` on the Mijn tab (editors only) and on the initial on desktop; aria-hidden so the buttons keep their names. The Wat is er nieuw row in Mijn keeps the announced `NewsDot`.
- News card: `NewsCard` on the book (top of the results) and the week menu (above the title), for editors. The headline comes from `spotlight` in `changelog.ts`; change it with its date for the next big thing. Shown while there is unread news and the spotlight is at most 7 days old, once per spotlight: closing it or opening the news stores the spotlight date. A small fade in, none with reduced motion. On 390 the sparkle drops so it fits on one line.
- Changelog 22 to 31 Dec: 31 Dec is three lines (Picnic with Kies nu from TASK-100, make or buy, the shopping list), 28 Dec one line about the icon, 22 Dec one line about Koppel aan recept. Dropped: the jump fix, the rename to vaste voorraad, the empty state, the full-week button and both back button lines.
- Welcome card on the shopping list: once per device (`recepten.shopping.welcome`), Begrepen closes it. With Picnic linked it names Naar Picnic and Kies nu; without, it points to linking Picnic in Mijn > Boodschappen. The Kies nu sentence was put to Jules (no label) of TASK-100; no answer yet, it matches the button on main.
- Checked at 390 and 1280, light and dark (design/nieuws in the mission home).
<!-- SECTION:NOTES:END -->

