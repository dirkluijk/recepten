---
id: TASK-66
title: Isolate e2e data between projects (share-print/tabbar flaky on mobile)
status: In Progress
assignee: []
created_date: '2026-12-15T09:43:39Z'
updated_date: '2027-01-01T14:07:43Z'
labels:
  - test
dependencies: []
ordinal: 66000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
CI run 49506479555 on c2718ea failed in the mobile project only, and passed locally and on a re-run: e2e/share-print.spec.ts counted 9 recipes instead of 8 in the whole-book print, and e2e/tabbar.spec.ts found no tab bar ('bar' undefined) while measuring the chin. The change under test was CSS in the recipe editor, so neither failure came from it. Likely cause: the chromium and mobile projects run in parallel against one web server and one e2e database (.wrangler/e2e). Chromium tests in e2e/auth.spec.ts create recipes (one is created, changed and deleted) and editors, so a mobile test that counts recipes or expects the anonymous layout can see their state for a moment. The tab bar check may also depend on the editor session or the route the shared state leads to.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Tests that change data cannot affect tests in another project, for example one database per project or the data-changing tests in their own serial project
- [x] #2 share-print counts the fixture recipes only, whatever other tests do
- [x] #3 The tab bar check does not depend on other tests' state
- [ ] #4 CI runs e2e several times in a row without these failures
- [x] #5 The offline preparation wait in auth.spec.ts does not time out in a full parallel run
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Also flaky (Jules, 2026-12-15, local only): e2e/auth.spec.ts 'the session survives a reload of the offline-ready app' failed once in a full local run, both tries, at about line 127: <html data-offline> stayed 'preparing' for 15 s instead of 'ready'. It passed on its own right after, in the next full run and in CI. Likely timing of the offline preparation (service worker and caches) under load in a full parallel run; Nora saw the same wait hang earlier in a checkout with old local state. Worth checking with the isolation: a fresh state per project and a longer or event-based wait for the offline preparation.

Dirk takes this along in the next iteration.

Another flaky test seen on 15 Dec: src/pages/FreezerPage.test.tsx once ended with an unhandled error from better-auth's session cleanup after the test (TypeError: target.removeEventListener is not a function, in better-auth/dist/client/broadcast-channel.mjs via a nanostores timer). All 14 tests passed; the full suite was green on the next two runs. Likely the session atom's delayed cleanup running after jsdom was torn down.
- e2e "the new recipe button in the header never wraps" (auth.spec.ts) is flaky locally and failed in the CI run on 3d5603c: `button.boundingBox()` returned undefined right after a viewport change (720 px). A wait for visible was added in TASK-42; it still flakes now and then.
- CI run on 67a01f1 failed in check on an unhandled error from src/pages/RecipePage.test.tsx: `TypeError: target.removeEventListener is not a function` in better-auth's broadcast-channel cleanup (session-refresh teardown via a nanostores timeout) after the test ended. 3d5603c reduces it by reading the session in the initial menu only while it is open; the next runs were green.

Changes (tests and test setup only):
- playwright.config.ts: auth.spec.ts, the only spec that changes data (editors, recipes, menu), moved from chromium into its own 'editors' project with dependencies on chromium, mobile and iphone. The browsing tests run in parallel on the seeded book first; the editor tests run after them in one worker, so no browsing test can see their recipes or users (AC 1, 2). Cost: locally the full run went from about 50 s to about 100 s on a busy machine; on CI the e2e job is about 3 min now, expect roughly a minute more.
- e2e/tabbar.spec.ts: measure() polls until the tab bar has a box again after a change of insets, instead of reading it once (AC 3).
- auth.spec.ts 'the new recipe button never wraps': polls the button's height; it had no box for a moment when the header re-rendered at a breakpoint (confirmed: it failed on origin/main in a local baseline run).
- auth.spec.ts 'the session survives a reload of the offline-ready app': waits up to 30 s for data-offline=ready; with the editor tests on their own the machine is less busy there too (AC 5).
- auth.spec.ts 'the day rows keep their place…' (TASK-45) failed once in a full run: the placeholder rows had no height yet in the first frame. It now polls until the seven rows are laid out before it measures; 8 repeats green.
- Unit tests: src/test/setup.ts releases better-auth's session stores after each file (src/test/auth-stores.ts, nanostores cleanStores). Nanostores ran their cleanup a second after the last listener, on a jsdom window that was already gone: the 'target.removeEventListener is not a function' error in FreezerPage and RecipePage. A unit test shows the store is unmounted at once.
Local result: 6 full e2e runs, all green except one run where Chromium reported ERR_NETWORK_IO_SUSPENDED (the Mac suspended networking), not a test problem. AC 4 is checked on CI after the push.

First CI run on 1d092f1: green, 77 passed, 6 skipped, no flaky test and no retry; the e2e job took 3m43s against 3m09s before. AC 4 stays open until a few more runs on main are green.

28 Dec: Jules saw the iphone scroll tests fail once with 'html intercepts pointer events', then pass three times in a row, also without his change. Looks flaky rather than caused by a change.

1 Jan: the check job on 565ae15 failed with all tests green: an unhandled 'window is not defined' from the dice ticker in src/menu/Browse.tsx, whose setInterval still set state after MenuPage.test.tsx had torn down. Fixed in 34f46bb (the ticker only sets state while the sheet is open).
<!-- SECTION:NOTES:END -->
