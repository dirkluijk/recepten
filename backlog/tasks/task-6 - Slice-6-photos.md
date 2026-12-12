---
id: TASK-6
title: 'Slice 6: photos'
status: To Do
assignee: []
created_date: '2026-12-12T15:57:15Z'
updated_date: '2026-12-12T18:41:30Z'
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
- [ ] #1 An editor can upload a photo from a phone; it is resized and stored in R2
- [ ] #2 Photos show on the recipe page, the overview and /boek; recipes without a photo still render well
- [ ] #3 An editor can remove or replace a recipe's photo in the editor
- [ ] #4 An editor can generate an AI image with @cf/black-forest-labs/flux-2-klein-4b at 1024x1024, see the candidate first and approve it or try again, also with @cf/black-forest-labs/flux-2-klein-9b
- [ ] #5 AI generation is only available to editors with a passkey session; the daily neuron limit is shown or handled with a clear message, and there is no bulk run
- [ ] #6 /beheer lists recipes without a photo so editors can go through them one by one
- [ ] #7 Each photo stores its source (upload or model id) and AI images show a small 'AI-beeld' label
- [ ] #8 Photos of viewed recipes stay available offline through the service worker cache, which does not grow without limit
<!-- AC:END -->
