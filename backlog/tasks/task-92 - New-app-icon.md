---
id: TASK-92
title: New app icon
status: Done
assignee: []
created_date: '2026-12-28T14:35:54Z'
labels:
  - ui
dependencies: []
ordinal: 92000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A new app icon: an open book with a heart and a spoon, cream on terracotta (#B44832). It replaces the plate icon as favicon, home screen icon and share image, and the bare book shows on the login pages.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The manifest from vite-plugin-pwa lists the new icons (64, 192, 512 and maskable 192 and 512); no second manifest
- [x] #2 index.html links an ico favicon, an svg favicon and a terracotta apple touch icon
- [x] #3 The login page and Mijn when signed out show the book in the accent colour, light and dark
- [x] #4 New file names, so neither the service worker precache nor a browser cache serves the old icons
- [x] #5 Files are optimised; no 1024 px PNGs in the bundle
- [x] #6 Tests for the manifest icons and the favicon links, changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The PNGs are rendered from the source SVGs with sharp at their target size as 128 colour palette PNGs (book-512 is 7 kB instead of 16 kB). book.ico holds the 16, 32 and 48 px favicons as PNG entries (2 kB instead of 15 kB). The svg favicon is the close cropped book from the set, which stays readable at 16 px; svgo made it larger, so it is kept as delivered plus a title. All icons live under /icons/book-* and the old pwa-*, maskable-icon, apple-touch-icon, favicon.ico and logo.svg are gone; the Worker's og:image, the push notification icon and the install card point to the new names. theme_color and background_color stay #FBF7F0: they colour the status bar and the splash screen, which match the cream app. The wordmark keeps its heart (TASK-30) and gets no book. BookMark draws the book inline with currentColor, so it follows the theme's accent. An app already on an iPhone home screen keeps the old icon until it is added again; Android updates it after a while.

Follow-up: the home screen icon on iPhone cannot follow the colour scheme. iOS takes one picture when the app is added, Apple documents no dark variant for web app icons, the manifest has no colour scheme field for icons, and WebKit's LinkIconCollector passes a link's media attribute on without evaluating it. So the apple touch icon is now the dark one (book-dark-180.png). The svg favicon (book-theme.svg, a new name so no browser keeps the old one) switches to the dark tile with @media (prefers-color-scheme: dark); an e2e test draws it in both schemes. Chrome, Edge and Firefox follow it; Safari may ignore the rule.
<!-- SECTION:NOTES:END -->
