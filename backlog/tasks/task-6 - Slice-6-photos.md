---
id: TASK-6
title: 'Slice 6: photos'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:15Z'
updated_date: '2026-12-12T18:49:51Z'
labels:
  - mvp
dependencies:
  - TASK-5
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Optional photo per recipe. 6a: upload from a phone, resized and stored in R2, shown on the recipe page, the overview and /boek, removable and replaceable in the editor. 6b: AI images through Workers AI (FLUX.2 Klein 4B at 1024x1024, with a retry on 9B), shown as a candidate that an editor approves before it is stored. Pexels is out (decision Dirk, 2026-12-12). No bulk generation: the free Workers AI budget is 10k neurons a day (4B about 104, 9B about 1364 per image).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An editor can upload a photo from a phone; it is resized and stored in R2
- [x] #2 Photos show on the recipe page, the overview and /boek; recipes without a photo still render well
- [x] #3 An editor can remove or replace a recipe's photo in the editor
- [ ] #4 An editor can generate an AI image with @cf/black-forest-labs/flux-2-klein-4b at 1024x1024, see the candidate first and approve it or try again, also with @cf/black-forest-labs/flux-2-klein-9b
- [ ] #5 AI generation is only available to editors with a passkey session; the daily neuron limit is shown or handled with a clear message, and there is no bulk run
- [ ] #6 /beheer lists recipes without a photo so editors can go through them one by one
- [ ] #7 Each photo stores its source (upload or model id) and AI images show a small 'AI-beeld' label
- [x] #8 Photos of viewed recipes stay available offline through the service worker cache, which does not grow without limit
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
6a: photos live in R2 bucket recepten-photos (binding PHOTOS, WEUR, lifecycle rule expires candidates/ after 1 day for 6b). PUT /api/edit/recipes/:slug/photo takes the image bytes, checks JPEG/WebP/PNG by magic bytes and size (max 4 MB), stores a new random key per photo and deletes the one it replaces; DELETE removes it; deleting a recipe removes its photo. GET /api/photos/:key serves with an immutable year-long cache. Migration 0008 adds recipes.photo_source ('upload' or a model id) and ai_usage for 6b. The editor shows the photo block for saved recipes: Maak foto (camera), Kies uit album, Andere foto, Verwijder foto; the browser scales to max 1600 px JPEG (createImageBitmap with EXIF orientation, <img> fallback). Photos show on cards, the recipe page (eager), the share sheet, the print page and as og:image. The service worker no longer prefetches photos: it keeps viewed photos CacheFirst, max 150 entries, 180 days, purgeOnQuotaError. 'Offline klaar' now means all recipe data is cached. e2e: upload a 2400x1800 JPEG, see 1600x1200 on the recipe page, still there offline after a reload, then remove it. Playwright now always starts its own preview (E2E_PORT, default 4173) because other checkouts on this machine ran a preview on 4173 and got reused.
<!-- SECTION:NOTES:END -->
