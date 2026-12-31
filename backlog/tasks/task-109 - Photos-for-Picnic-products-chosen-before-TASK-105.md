---
id: TASK-109
title: Photos for Picnic products chosen before TASK-105
status: Done
assignee:
  - '@jules'
created_date: '2026-12-31T23:52:31Z'
labels:
  - weekmenu
  - api
dependencies:
  - TASK-105
ordinal: 109000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Choices made before TASK-105 kept no image id, so Dirk sees no photos. A one-off backfill finds them in small batches, in the background, and keeps only Picnic's image id.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 For remembered products without an image id, the photo is found by a search on the product's exact name, matched on the product id; only the image id from Picnic's host is kept
- [x] #2 In batches of at most five per call, inside the subrequest budget; a product without a photo is not asked again
- [x] #3 Started in the background when Boodschappen or Gekoppelde producten opens while photos are missing, a few calls per visit, not on every render
- [x] #4 When Picnic fails, everything works on without photos
- [x] #5 Reviewed by Nora · picnic; tests; changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
backfillImages (worker/picnic/products.ts) picks five picnic_product_items with image_id NULL, runs searchAll on each item's name with one budgeted client, and stores picnicImageId of the tile with the same id, or "" when none fits (readChoices shows no photo for ""). A failing search stops the loop; those items stay NULL for a next visit. The client (backfillImages in src/menu/picnic.ts) calls it up to eight times in a row per visit while it finds photos and some are left, and on any success reads the list or the choices again; errors are swallowed. A background start was chosen over a button: it costs one call per visit once everything has a photo or was looked for, and Dirk sees the photos without doing anything.
Nora · picnic round 1 (not ready), fixed: the update also matches the product id that was looked up and image_id IS NULL, and a photo only counts as found when a row changed, so a choice replaced during the search keeps its own state (test added).
Nora · picnic round 2: ready on 69dea04..f0b30a4.
<!-- SECTION:NOTES:END -->
