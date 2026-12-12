---
id: TASK-8
title: 'Slice 8: share and print'
status: In Progress
assignee: []
created_date: '2026-12-12T15:57:15Z'
updated_date: '2026-12-12T18:07:23Z'
labels:
  - mvp
dependencies:
  - TASK-2
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Public link per recipe with link preview metadata, and print CSS for one recipe and the whole book.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each recipe has a stable public URL that opens without login
- [x] #2 Shared links show a title, description and image in link previews
- [x] #3 A single recipe prints cleanly without navigation or controls
- [x] #4 The whole book prints with chapter and recipe page breaks
- [ ] #5 Print output is checked in iOS Safari and desktop Chrome
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Share: recipe page has Delen and Afdrukken buttons. Delen opens a ShareSheet (design spec): preview card with the URL, Kopieer link (Clipboard API with a textarea fallback), Stuur via WhatsApp (wa.me link), Meer opties only where the Web Share API exists, and a 'Voor N personen' switch when the servings were changed (link gets ?p=N). Toast 'Link gekopieerd'.

Link previews: the app is a SPA, so the Worker now runs first for /recept/* (wrangler run_worker_first, ASSETS binding) and rewrites the Open Graph and Twitter tags of index.html with HTMLRewriter (worker/share.ts): title, description (chapter, servings, first ingredients), og:url and og:image. The image is the app icon until recipes have photos; slice 6 should switch og:image to the recipe photo. An unknown slug gets the plain shell.

Print: print CSS with @page A4 and 14 mm margins. The print layout (PrintRecipe) only renders while printing (button or beforeprint), so the page has no hidden copy. One recipe per page with the chapter band, kicker with page code, ingredients column, steps, note and a footer with the share URL. Scaled servings print scaled. /boek shows the whole book as A4 pages: cover, Inhoud with page codes, a title page per chapter and every recipe, with break-before per page; linked from the overview as 'Hele boek afdrukken'. The band sits at the left of the printable area, inside the 14 mm page margin.

Tests: worker tests for the meta rewrite and escaping, app tests for share, print and the book page, Playwright for the preview tags, copy, print emulation with screenshot and PDF page counts (one page per recipe; book = cover + contents + chapters + recipes). Desktop Chrome checked with real data: 1 page per recipe, 99 pages for the book. AC #5 still needs a check in iOS Safari (also as installed PWA).
<!-- SECTION:NOTES:END -->
