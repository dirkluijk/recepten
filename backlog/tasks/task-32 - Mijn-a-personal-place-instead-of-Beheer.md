---
id: TASK-32
title: 'Mijn: a personal place instead of Beheer'
status: Done
assignee: []
created_date: '2026-12-13T00:25:00Z'
labels: []
dependencies: []
ordinal: 32000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Beheer becomes a personal place, "Mijn": account, Weergave, Wat is er nieuw and the book settings. On desktop it is always visible in the top right of the top bar; on mobile the existing tab gets the same personal name and mark.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Desktop top bar shows the editor's initial in a circle at the top right, leading to the personal place; signed out it shows Inloggen
- [x] #2 The mobile tab is called Mijn and shows the same initial (a person icon when signed out)
- [x] #3 The name comes from the existing session; no new endpoints and no hardcoded names
- [x] #4 Checked at 375px and on desktop
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Name: "Mijn". The tab and the top bar button say Mijn; the page heading is the editor's first name from the session (`firstName` in the editor context), with Mijn as fallback. The route stays `/beheer`, so links and the service worker keep working.
- Desktop (720px and up): a dark circle with the initial at the top right of the top bar and the overview header, linking to `/beheer`. Signed out it is a small Inloggen button that asks for a login and then opens `/beheer`. Below 720px the top bar button is hidden, the tab bar is the way in.
- Mobile tab: an outlined circle with the initial instead of the settings icon; a person icon when signed out. Behaviour is unchanged (login first, disabled offline).
- No new endpoints and no hardcoded names. "Beheer" in the account page link, the overview footer and the Wat is er nieuw text now says Mijn.
- Checked at 375px and 1280px, signed in and out (screenshots in the mission home under design/mijn).
- Review nit (not changed): the old desktop account button led to `/account`; the new one leads to `/beheer`, where the account row is the first item.
- Weergave (Licht, Donker, Systeem) is now the first item on the Mijn page, above Account, so it is one tap from the circle. Not in the top bar itself, to keep it calm.
- Next time: the circle opens a small menu (popover) instead of going straight to the page, with Weergave at the top, then Account, Wat is er nieuw and a link to the book settings. Not built yet; the circle still links to `/beheer`.
<!-- SECTION:NOTES:END -->
