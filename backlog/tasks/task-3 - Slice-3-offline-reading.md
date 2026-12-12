---
id: TASK-3
title: 'Slice 3: offline reading'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:14Z'
labels:
  - mvp
dependencies:
  - TASK-2
ordinal: 3000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
vite-plugin-pwa for the app shell plus explicit caching of all recipe data and photos.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 App is installable as a PWA with a manifest and icons
- [ ] #2 After the first visit all recipes and their photos are cached
- [ ] #3 The UI shows a 'ready offline' state once caching is complete
- [ ] #4 With the network off every recipe and photo can be opened (Playwright offline test)
- [ ] #5 Edit actions are disabled or clearly unavailable while offline
<!-- AC:END -->
