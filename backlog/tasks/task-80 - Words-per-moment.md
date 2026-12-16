---
id: TASK-80
title: Words per moment
status: Done
assignee: []
created_date: '2026-12-16T20:37:50Z'
labels:
  - ui
dependencies: []
ordinal: 80000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Labels follow the moment of a chapter (TASK-79), so a drink is not "eaten". Only a drink changes the verb; a dessert is still eaten and only gets "snoepen" in the greeting and under Verras me. The texts live in one table in src/lib/momentText.ts.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The greeting in the book follows the chosen chapter: wat eten, snoepen or drinken we vandaag; no chapter or a sauce chapter keeps eten; also without a name
- [x] #2 Verras me says Al even niet gegeten, gesnoept or gedronken for the chosen moment
- [x] #3 The dice sheet says gedronken for a drink in its meta line, footer and empty state
- [x] #4 The recipe page says Laatst gedronken for a drink, with Bekijk die dag as the link
- [x] #5 Cook mode, the week menu, history, Vriezer, the Inspiratie lists, the offline message and older Wat is er nieuw lines stay as they are
- [x] #6 Unit tests per moment and an e2e in light and dark; changelog line on 16 Dec
<!-- AC:END -->
