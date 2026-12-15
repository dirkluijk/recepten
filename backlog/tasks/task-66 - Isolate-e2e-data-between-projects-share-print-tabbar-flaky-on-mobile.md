---
id: TASK-66
title: Isolate e2e data between projects (share-print/tabbar flaky on mobile)
status: To Do
assignee: []
created_date: '2026-12-15T09:43:39Z'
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
- [ ] #1 Tests that change data cannot affect tests in another project, for example one database per project or the data-changing tests in their own serial project
- [ ] #2 share-print counts the fixture recipes only, whatever other tests do
- [ ] #3 The tab bar check does not depend on other tests' state
- [ ] #4 CI runs e2e several times in a row without these failures
<!-- AC:END -->
