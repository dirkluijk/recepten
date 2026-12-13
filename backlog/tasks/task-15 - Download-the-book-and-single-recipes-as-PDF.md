---
id: TASK-15
title: Download the book and single recipes as PDF
status: Done
assignee: []
created_date: '2026-12-12T18:53:45Z'
updated_date: '2026-12-13T18:51:08Z'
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
- [x] #1 A measured full book render (browser ms, bytes, photos and fonts complete) is recorded before building
- [x] #2 GET endpoints return the book and a single recipe as PDF, rendered from the print CSS and cached in R2 with a version key that changes on every recipe or book change
- [x] #3 Download PDF on /boek and on a recipe; on iOS through navigator.share with a File when canShare allows it, otherwise a normal download
- [x] #4 Offline the button explains that a PDF needs a connection
- [x] #5 Stays within Workers Free; renders are rate limited and a busy or failed render gives a clear message
- [x] #6 Tests cover the cache key, the endpoints and the UI
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Measured before building (12 Dec 2026, probe Worker on the same account): one full /boek render through the Quick Action PDF took X-Browser-Ms-Used 3983 ms (4.9 s wall), 1.54 MB, 99 A4 pages, Fraunces and Inter embedded, layout identical to the print CSS. No live recipe had a photo yet, so photo completeness is not measured; networkidle0 waits for images. Workers Free (10 browser minutes a day) allows about 150 book renders a day, and the R2 cache makes most downloads free.

GET /api/pdf/boek and /api/pdf/recept/:slug?p=N (public, like the recipes). The Worker hashes everything that shows in the PDF (recipes, chapters, labels, units without usage) plus the stylesheet name of the deployed app, and keeps one PDF per version in the photo bucket under pdf/ (pdf/boek-<hash>.pdf, pdf/recept/<slug>-<servings>-<hash>.pdf); older versions are removed after a new render. Photo keys cannot contain a slash, so /api/photos never serves these. Cache misses go through PDF_RATE_LIMIT (4 a minute) and Browser Run with emulateMediaType print, networkidle0 and waitForSelector .print-recipe. A single recipe renders /boek?recept=<slug>&p=N, a print route that shows only that recipe page, because the recipe page only renders its print layout on beforeprint.

UI: Download PDF on /boek and next to Afdrukken on a recipe (with the scaled servings). Where navigator.canShare accepts the file (iOS) it opens the share sheet; when Safari refuses because the tap is too long ago, a second button 'Bewaar of deel de PDF' appears. Elsewhere a normal download. Offline the button is disabled with 'PDF maken kan alleen online.' The iOS print fallback dialog now also offers the PDF.

Verified by Dirk on 13 Dec 2026: Download PDF on /boek and on a recipe works in the installed iOS app (share sheet, layout correct).
<!-- SECTION:NOTES:END -->
