---
id: TASK-96
title: Choose a Picnic product per shopping line
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T17:39:09Z'
updated_date: '2026-12-31T17:55:06Z'
labels:
  - weekmenu
dependencies:
  - TASK-95
ordinal: 96000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Picnic step 2 (Vera, 31 Dec): with the household's Picnic account linked (TASK-95), an editor searches Picnic for a shopping line and picks a product; the choice is remembered per normalized ingredient name for the household, so later weeks reuse it. For a line without a choice the app proposes the one product bought before, if there is exactly one. No cart writes in this slice. Jules builds the product sheet in the UI on this API.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An editor-only search under /api/menu/picnic/ returns products with id, name, brand, pack size, price, availability and an image URL only when Picnic gives one (shown, never stored), with products bought before (Picnic's RFY section) as a separate group on top
- [x] #2 A chosen product (id, name, pack size, when and by whom) is stored per normalized ingredient name for the household and can be cleared
- [x] #3 For a name without a choice, the proposal is the only available product bought before, otherwise none
- [x] #4 No cart, order or payment calls; the kill switch and an unlinked or expired account turn the endpoints off with a plain message; no Picnic key reaches the client
- [x] #5 Each call makes a bounded number of Picnic requests (proposals for a few names per call)
- [x] #6 Tests use mocked Picnic responses
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave): Picnic's product search is an RSC page plus a server action (search-page-results, fetchSearchResults), which needs the page's chunks to find the action id. Rebuilding that by hand would copy most of picnic-api, so search goes through picnic-api 5.13.0 (pinned; no dependencies; runs on Workers: its node:crypto MD5 works in workerd, and the Worker bundle grows about 75 KB gzipped). Linking (TASK-95) keeps its own fetch adapter. The library also contains cart, checkout and payment code; this app only calls catalog.getSearchResults and getImageUrl. One search is a few requests to Picnic (page, chunks, action); proposals take at most 3 names per call and stop at the first failure. Endpoints under /api/menu/picnic (editor-only, origin check on writes, no-store, kill switch): GET search?q= (1..100 chars) -> { query, boughtBefore (RFY, max 6), results (max 12, no doubles), proposal (the only available RFY product, else null) }; GET products -> { [pantryKey]: PicnicChoice }; PUT products { name, product | null } stores or clears per pantryKey (product id, name, brand, pack, chosen by, chosen at), works without a live link (no Picnic call); POST proposals { names (max 3) } -> { [pantryKey]: product | null } for names without a choice. Search and proposals need a linked account (409 'Koppel eerst Picnic in Mijn › Boodschappen.'); a 401/403 from Picnic marks the read key expired (conditional, as in TASK-95); errors are plain messages, never logged. Image URLs come from Picnic's static host and are only returned, never stored (migration 0031 has no image column). Types in shared/types.ts (PicnicProduct, PicnicSearch, PicnicChoice). Tests fake the catalog where picnic-api is opened (picnicCatalog.open) and refuse any fetch. No changelog line: nothing visible until Jules' product sheet.

On Jules' request: every line of GET /api/menu/shopping/:week now carries product (the household's PicnicChoice for its pantryKey, or null), read from D1 only, no Picnic call. Whether Picnic is linked comes from GET /api/menu/picnic (state). Jules' other wishes map to the existing names: quantity (not unitQuantity), imageUrl null when absent, PUT /api/menu/picnic/products (not /api/menu/shopping/products).

Review round 1 (Nora · picnic), two belangrijk fixed: (1) the proposal now looks at every available product bought before, the list of six is only cut for display (test with more than six); (2) Picnic requests are capped for real: every request of picnic-api goes through its HttpClient.fetchResponse, which the catalog wraps with a budget of 20 per call of ours (requests past it fail before anything is sent, also the parallel chunk downloads), and a proposals call uses one client for all names, so they share that budget. Client timeout 10 s. Tests on the real picnic-api class with a faked fetch.

Review round 2 (Nora · picnic): ready. Live 31 Dec 18:54 (17:54 UTC) as c79d599 (run 53011329551), migration 0031_picnic_products applied. Jules builds the product sheet on this API.

UI (Jules): a line's sheet shows 'Picnic-product' only when Picnic is linked (GET /api/menu/picnic), with the line's product or 'Kies product'. The chooser (src/menu/PicnicProduct.tsx) searches on the name without brackets after a pause in typing, lists 'Eerder gekocht' and then the results with pack, unit price and price; a product that is not available is dimmed and cannot be chosen. A tap saves with PUT products and counts on screen for every line of that pantry key; 'Wis keuze' sends null. A failure shows the server's own sentence, with 'Koppel opnieuw' to Mijn on a 409. Ontkoppel in Mijn is a small outlined button with the app's confirm dialog. Next to it, not in the ACs: when next week is full the week menu shows 'Klaar met plannen' with 'Naar de boodschappen' in the place of the plan bar. /proposals is not used yet.
<!-- SECTION:NOTES:END -->
