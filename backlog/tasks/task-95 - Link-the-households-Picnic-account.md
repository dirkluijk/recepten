---
id: TASK-95
title: Link the household's Picnic account
status: Done
assignee:
  - '@dave'
created_date: '2026-12-31T17:08:33Z'
updated_date: '2026-12-31T17:29:12Z'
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
- [x] #1 Mijn > Boodschappen has a Picnic section: not linked, e-mail and password, an SMS code when Picnic asks for one, then linked with the account's e-mail address, who linked it and when, and an Ontkoppel button
- [x] #2 One link per household, shared by all editors
- [x] #3 A small adapter in worker/picnic/ calls Picnic with fetch (no npm client), for login, the second factor, logout and a check that reads the user; never checkout or payment
- [x] #4 The password is never stored or logged; only Picnic's auth key is stored, encrypted with AES-GCM under the Worker secret PICNIC_KEY_SECRET; no key or password appears in logs or responses
- [x] #5 Ontkoppel logs out at Picnic and deletes the stored key, also when Picnic does not answer
- [x] #6 Editor-only endpoints under /api/menu/picnic/* with the origin check and no-store; anonymous visitors get 401
- [x] #7 The kill switch PICNIC_ENABLED turns every Picnic endpoint off, and the section tells so; without PICNIC_KEY_SECRET Picnic is off as well
- [x] #8 Failures of Picnic (wrong password, wrong code, blocked, down, expired link) give a plain Dutch message
- [x] #9 Tests use mocked Picnic responses; CI never calls Picnic
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Build (Dave): migration 0030 adds picnic_link (one row: state code|linked|expired, encrypted auth key + IV, a random device id per link sent as x-picnic-did, account e-mail, linked_by, linked_at, pending_until). worker/picnic/client.ts follows MRVDH/picnic-api v5.13.0 (host storefront-prod.nl.picnicinternational.com/api/15, okhttp user agent, x-picnic-agent 30100;1.255.0-15640;, login with the MD5 of the password as secret and client_id 30100, 2FA via /user/2fa/generate {channel: SMS} and /user/2fa/verify {otp} which returns a new key, GET /user for the e-mail and the check, POST /user/logout); fetch only, 10 s timeout; Picnic errors map to plain Dutch messages (AUTH_INVALID_CRED, OTP_NOT_VALID, 403 HTML = blocked, 401/403 = expired, rest = down) and never carry the key, password or body; they are InputErrors, so the error handler does not log them. worker/picnic/secret.ts: AES-GCM, key = SHA-256 of PICNIC_KEY_SECRET, random 12-byte IV, fixed additional data. worker/picnic/link.ts: login (409 while linked), code (10 minutes; expired code drops the row), check (a key Picnic refuses or that cannot be decrypted sets state expired and wipes it), unlink (logout best effort, always deletes). Endpoints: GET /api/menu/picnic (status, also when off: enabled false), POST /api/menu/picnic/login, /code, /check, DELETE /api/menu/picnic; all under the /api/menu guard (host, editor, origin on writes, no-store); 503 'Picnic staat uit.' when PICNIC_ENABLED is not 'true' or PICNIC_KEY_SECRET is empty. PICNIC_ENABLED is a secret, not a var, so it changes without a deploy. UI: ManagePicnic under Mijn > Boodschappen (a separate component next to ManageShopping, so Jules' TASK-93 changes there do not collide): login form, SMS code, linked account with who and when, Ontkoppel with a confirm; on opening, a linked account is checked. Commands for Dirk in docs/development.md (Picnic).

Review round 1 (Nora · picnic), two belangrijk fixed: (1) a 401/403 from Picnic on the SMS verification now drops the waiting row (409 'De code is verlopen. Log opnieuw in bij Picnic.'), and the page reloads the status after an error, so it shows the login again; (2) checkPicnic only expires the key it read (WHERE state = 'linked' AND auth_key IS <read key>), so a new link by another editor in the meantime stays; the drop of a waiting login is conditional the same way. Tests for both, including the race.

Review round 2 (Nora · picnic): ready. Live 31 Dec 18:28 (17:28 UTC) as 2c6c098 (run 53007628494), migration 0030_picnic_link applied. Picnic stays off in production until Dirk sets PICNIC_KEY_SECRET and PICNIC_ENABLED (docs/development.md); the first real link is the first test against Picnic.
<!-- SECTION:NOTES:END -->
