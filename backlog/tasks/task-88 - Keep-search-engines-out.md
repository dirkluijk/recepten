---
id: TASK-88
title: Keep search engines out
status: Done
assignee: []
created_date: '2026-12-18T09:15:38Z'
updated_date: '2026-12-18T09:17:41Z'
labels:
  - app
dependencies: []
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The book is semi-private: links shared with friends must keep working, without extra security, but search engines should not crawl or list it. robots.txt only stops crawling, not indexing of links found elsewhere, so every response also carries a noindex header and the app page a robots meta tag.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 /robots.txt answers as text/plain with 'User-agent: *' and 'Disallow: /', never the app shell, and the service worker does not cache it
- [x] #2 Every response carries 'X-Robots-Tag: noindex, nofollow': pages, recipe link previews, the API, redirects and the built files under /assets and /icons
- [x] #3 index.html has <meta name="robots" content="noindex">
- [x] #4 Shared recipe links and their link previews keep working as before
- [x] #5 Worker and e2e tests cover robots.txt and the header on html, api and assets
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- public/robots.txt is a plain asset; with not_found_handling none and the service worker's glob (no .txt), it is never answered with the app shell or cached by the service worker.
- worker/index.ts wraps every fetch response in noIndex (X-Robots-Tag: noindex, nofollow), including redirects, recipe link previews, API answers and assets served through the Worker.
- /assets/* and /icons/* skip the Worker (run_worker_first), so public/_headers adds the same header there. _headers rules do not apply to responses from Worker code, hence both.
- index.html has <meta name="robots" content="noindex">, which the recipe link previews (worker/share.ts) keep.
- Tests: worker/robots.test.ts (robots.txt, the header on every Worker response, the _headers rule) and e2e/robots.spec.ts (robots.txt as text/plain, the meta tag, and the header on /, /weekmenu, /api/health, a built script and an icon through the real asset layer).
- No 'Wat is er nieuw' line: nothing changes for the people who use the app.

Review (Nora, light): ready. Suggestion, not built: 'Disallow: /' for every bot can stop link previews from bots that follow robots.txt; Slack, WhatsApp and iMessage do not, so the usual sharing routes keep their previews. Twitterbot and LinkedInBot do follow it according to their docs (not checked). If previews are wanted there, add a group for those bots that allows /recept/ and /api/photos/; the noindex header still keeps them out of search results.
<!-- SECTION:NOTES:END -->
