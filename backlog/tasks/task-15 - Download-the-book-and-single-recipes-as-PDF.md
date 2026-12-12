---
id: TASK-15
title: Download the book and single recipes as PDF
status: In Progress
assignee: []
created_date: '2026-12-12T18:53:45Z'
labels:
  - mvp
dependencies: []
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Printing from the installed iOS web app does not work (iOS 27, WebKit bug 327504), and Dirk wants to download all recipes as a PDF. Following the research in the mission (pdf-export-options.md), the Worker renders /boek and /recept/:slug with the existing print CSS through Cloudflare Browser Run (Quick Action PDF, BROWSER binding) and caches the result in R2 under a key that changes with every recipe or book change. Workers Free only: measure one full book render first (X-Browser-Ms-Used, size, photos and fonts) and stop if it does not fit 10 browser minutes per day and one request per 10 seconds.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A measured full book render (browser ms, bytes, photos and fonts complete) is recorded before building
- [ ] #2 GET endpoints return the book and a single recipe as PDF, rendered from the print CSS and cached in R2 with a version key that changes on every recipe or book change
- [ ] #3 Download PDF on /boek and on a recipe; on iOS through navigator.share with a File when canShare allows it, otherwise a normal download
- [ ] #4 Offline the button explains that a PDF needs a connection
- [ ] #5 Stays within Workers Free; renders are rate limited and a busy or failed render gives a clear message
- [ ] #6 Tests cover the cache key, the endpoints and the UI
<!-- AC:END -->
