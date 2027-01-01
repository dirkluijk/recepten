---
id: TASK-105
title: A tiny photo of the Picnic product on the shopping list
status: Done
assignee:
  - '@jules'
created_date: '2026-12-31T23:23:36Z'
labels:
  - weekmenu
  - ui
dependencies:
  - TASK-100
ordinal: 105000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dirk's idea: a tiny, rounded photo of the chosen Picnic product on its line of the shopping list, lazy and with a fixed size so nothing shifts; for a set of products the first two as a small stack; without a photo nothing at all.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A remembered product keeps Picnic's image id (never a file), only from Picnic's own image host; reviewed by Nora · picnic
- [x] #2 A line shows a 30 px rounded photo, lazy, with fixed width and height; a set shows the first two as a stack; no photo means no frame
- [x] #3 Screenshots at 360, 390, 768, 1000 and 1280, light and dark, in design/fotootjes for Vera
- [x] #4 Tests and a changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Migration 0036 adds image_id to picnic_product_items. The chooser sends the search's imageUrl with each product; picnicImageId (worker/picnic/client.ts) keeps the id only when the URL is on storefront-prod.nl.picnicinternational.com/static/images/, and reading builds .../<id>/small.png again. The proposal uses it for chosen products too. There is no CSP in the app; the photos come from the same host the chooser already shows. Below 440 px a line with a photo shows only the photo (the product's name and pack take too much room there); lines without a photo keep the name. Choices made before this keep no photo until chosen again.

Vera's review of the screenshots (1 Jan): approved. Her checks: the Boodschappen tab touching the right edge at 360 px was already so before this task, so it is TASK-108; the stack's back tile at 1000 px now keeps 4 px from the product text, checked with a long product name.
Nora · picnic reviewed the API and storage commit (1bc361d): ready, no findings.
Follow-up (Dirk, via Vera): the line sheet's 'Picnic-product' card shows the photo too, 46 px on the left, the stack for a set, the card as before without a photo. ProductThumbs moved to src/menu/PicnicProduct.tsx with a size; the changelog line of the list photos now names the sheet as well.
<!-- SECTION:NOTES:END -->

Parked 1 Jan 02:10 (01:10 UTC) on branch `fix/source-path`, past the night's limit: the source line under an ingredient is built from parts, so when room runs out the dish shortens and the linked recipe ('› Tzatziki') stays; a title holds the whole path. Lint, typecheck, unit tests and e2e green locally (only the known flaky offline reload). The 'voor' paths themselves are live since 333796e, in the list, the sheet, Kopieer and the Picnic proposal. To do: rebase, push to main, watch CI.

Next (Dirk agreed, 1 Jan): in the line sheet, fold the six kind chips behind one row 'Soort: Houdbaar ›' in the style of the sheet's other rows; a tap unfolds the chips.
