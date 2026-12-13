---
id: TASK-17
title: Deploy main from CI
status: To Do
assignee: []
created_date: '2026-12-12T19:28:39Z'
updated_date: '2026-12-13T08:48:11Z'
labels:
  - deploy
dependencies:
  - TASK-10
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Split from TASK-10 AC 3: deploy main from GitHub Actions after the checks pass, with a scoped Cloudflare API token as a GitHub secret. Today deploys run by hand with a local wrangler login.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A GitHub Actions job deploys main after lint, typecheck, test, build and e2e pass
- [ ] #2 It uses a Cloudflare API token scoped to this Worker, D1, R2 and Workers AI, stored as a GitHub secret
- [ ] #3 Remote D1 migrations run before the deploy
- [ ] #4 No account id or token is committed
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Until CI deploys main: one deployer per session, named by Vera at the start; nobody else runs npm run deploy or db:migrate:remote. Reason: on 2026-12-13 at 01:03 (00:03 UTC) Jules and Dave both deployed c2c9c01 within 5 seconds (5dc393a2 and 37fa13ba), and a migration was applied remotely while its review was still open. Migration numbers: two files share 0011 (0011_menu_lists, 0011_chapter_mode), both applied remotely; they stay as they are, because renaming an applied migration makes wrangler run it again. Claim the next number with the team before you create a migration.

Deploy from a clean worktree (agreed 2026-12-13): the deployer keeps ~/workspace/recepten-deploy, a git worktree with its own node_modules, detached on the exact sha whose CI run is green (git fetch, git checkout --detach <sha>, npm ci when the lockfile changed, then npm run db:migrate:remote when a migration is open, then npm run deploy). Nobody else works, pulls or builds there, and it has no .dev.vars. Reason: on 2026-12-13 at 09:38 (08:38 UTC) a git pull in the shared ~/workspace/recepten landed between the CI check and the build, so a commit with an unapplied migration (0013) went live for about 35 seconds. Others read main with git fetch and git show origin/main:<path> instead of pulling in a checkout someone else uses. The version line at the bottom of Mijn shows the sha that was built.
<!-- SECTION:NOTES:END -->
