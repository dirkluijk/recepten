---
id: TASK-3
title: 'Slice 3: offline reading'
status: Done
assignee: []
created_date: '2026-12-12T15:57:14Z'
updated_date: '2026-12-12T16:33:59Z'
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
- [x] #1 App is installable as a PWA with a manifest and icons
- [x] #2 After the first visit all recipes and their photos are cached
- [x] #3 The UI shows a 'ready offline' state once caching is complete
- [x] #4 With the network off every recipe and photo can be opened (Playwright offline test)
- [x] #5 Edit actions are disabled or clearly unavailable while offline
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
vite-plugin-pwa (generateSW, autoUpdate) precaches the shell, icons and the latin font subsets. /api/* is NetworkFirst (4 s timeout) with cache fallback, /api/photos/* is CacheFirst; the photo endpoint itself comes in slice 6 and uses photoUrl() from src/offline/caches.ts. On the first visit the data loads before the service worker controls the page, so prepareOffline() fetches missing entries again through it and waits until the cache has them. The overview footer shows 'Alle N recepten staan klaar voor offline gebruik'. AC 5: there are no edit actions yet; an offline banner says editing needs internet, and slice 5 should use useOffline().online from src/offline/context.ts to disable edit controls. Icons come from public/icons/logo.svg via npm run icons. npm audit reports moderate glob/minimatch advisories in workbox-build (build-time only).

The overview footer text moved to an OfflineIndicator in the top bar (preparing with 'N van M offline', ready, offline, failed) per the design spec. OfflineBanner is kept for screens that need the network (editor, slice 5).
<!-- SECTION:NOTES:END -->
