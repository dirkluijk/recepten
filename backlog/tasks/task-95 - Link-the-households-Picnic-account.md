---
id: TASK-95
title: Link the household's Picnic account
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-31T17:08:33Z'
labels:
  - weekmenu
dependencies: []
ordinal: 95000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Picnic step 1 (Vera, 31 Dec, Dirk approved): one shared Picnic account per household, linked once for all editors, through a small server-side adapter on Picnic's unofficial app API. Dirk accepts that this API can break; there is no disclaimer in the UI, only a plain message when Picnic fails. This slice only links and unlinks the account and checks that the link works; searching products and filling the cart come later. Context in the mission home: picnic-api.md, picnic-bestellingen.md, ideas-later.md (Picnic, 2026-12-31) and boodschappen-design.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Mijn > Boodschappen has a Picnic section: not linked, e-mail and password, an SMS code when Picnic asks for one, then linked with the account's e-mail address, who linked it and when, and an Ontkoppel button
- [ ] #2 One link per household, shared by all editors
- [ ] #3 A small adapter in worker/picnic/ calls Picnic with fetch (no npm client), for login, the second factor, logout and a check that reads the user; never checkout or payment
- [ ] #4 The password is never stored or logged; only Picnic's auth key is stored, encrypted with AES-GCM under the Worker secret PICNIC_KEY_SECRET; no key or password appears in logs or responses
- [ ] #5 Ontkoppel logs out at Picnic and deletes the stored key, also when Picnic does not answer
- [ ] #6 Editor-only endpoints under /api/menu/picnic/* with the origin check and no-store; anonymous visitors get 401
- [ ] #7 The kill switch PICNIC_ENABLED turns every Picnic endpoint off, and the section tells so; without PICNIC_KEY_SECRET Picnic is off as well
- [ ] #8 Failures of Picnic (wrong password, wrong code, blocked, down, expired link) give a plain Dutch message
- [ ] #9 Tests use mocked Picnic responses; CI never calls Picnic
<!-- AC:END -->
