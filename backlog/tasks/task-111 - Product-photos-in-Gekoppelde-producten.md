---
id: TASK-111
title: Product photos in Gekoppelde producten
status: Done
assignee: []
created_date: '2027-01-01T00:54:50Z'
updated_date: '2027-01-01T12:50:05Z'
labels:
  - picnic
dependencies: []
ordinal: 111000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In Mijn › Gekoppelde producten each linked product shows its photo next to the ingredient and product name, like the Picnic preview and the product chooser. Request from Dirk (1 Jan 2027), for the next session.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each row in Gekoppelde producten shows the product's photo, or a quiet placeholder without one
- [ ] #2 The rows keep their layout on a narrow phone, in light and dark
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Each row in Mijn › Gekoppelde producten now starts with the product photo in the same 44 px square as the Picnic preview (.product-image: white behind a photo, the sunken colour as a quiet placeholder without one). One photo per row: for a set, the first product's. Photos missing from older choices are fetched as before (backfill when the list opens). Not checked on a device or in a screenshot: the row layout on a narrow phone; it reuses the preview's square and the row already wraps its text (min-width: 0).

Follow-up (Vera): without a photo there is no empty square any more, as on the shopping list. The photo moved to the right, before Wissel and Wis, so the text of every row starts at the same place with or without a photo. Screenshots at 360 and 1280, light and dark (mocked API, drawn placeholder photos): design/gekoppeld/ in the mission folder.
<!-- SECTION:NOTES:END -->
