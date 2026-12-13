---
id: TASK-17
title: Deploy main from CI
status: Done
assignee: []
created_date: '2026-12-12T19:28:39Z'
updated_date: '2026-12-13T20:51:13Z'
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
- [x] #1 A GitHub Actions job deploys main after lint, typecheck, test, build and e2e pass
- [x] #2 It uses an account-owned Cloudflare API token with Workers Editor and D1 Write on the account and Zone Workers Routes Write on dirkluijk.nl, stored as a secret of the production environment
- [x] #3 Remote D1 migrations run before the deploy
- [x] #4 No account id or token is committed
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Until CI deploys main: one deployer per session, named by Vera at the start; nobody else runs npm run deploy or db:migrate:remote. Reason: on 2026-12-13 at 01:03 (00:03 UTC) Jules and Dave both deployed c2c9c01 within 5 seconds (5dc393a2 and 37fa13ba), and a migration was applied remotely while its review was still open. Migration numbers: two files share 0011 (0011_menu_lists, 0011_chapter_mode), both applied remotely; they stay as they are, because renaming an applied migration makes wrangler run it again. Claim the next number with the team before you create a migration.

Deploy from a clean worktree (agreed 2026-12-13): the deployer keeps ~/workspace/recepten-deploy, a git worktree with its own node_modules, detached on the exact sha whose CI run is green (git fetch, git checkout --detach <sha>, npm ci when the lockfile changed, then npm run db:migrate:remote when a migration is open, then npm run deploy). Nobody else works, pulls or builds there, and it has no .dev.vars. Reason: on 2026-12-13 at 09:38 (08:38 UTC) a git pull in the shared ~/workspace/recepten landed between the CI check and the build, so a commit with an unapplied migration (0013) went live for about 35 seconds. Others read main with git fetch and git show origin/main:<path> instead of pulling in a checkout someone else uses. The version line at the bottom of Mijn shows the sha that was built.

CI deploy (2026-12-13): a deploy job in .github/workflows/ci.yml, only on a push to main, needs check and e2e, environment production (limited to main) with the secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. Steps: npm ci, npm run db:migrate:remote, npm run deploy, then a smoke check that health answers 200 and the live bundle holds the commit's short sha (the version line). Without the secrets the job skips with a notice. Permissions stay contents: read; the deploy checkout does not keep credentials. Cancelling: the workflow's concurrency group now cancels only pull request runs; a run on main is never cancelled once it started, so its deploy never stops halfway, and a newer push waits and replaces any run still waiting. The deploy job has its own group deploy-production with cancel-in-progress false. A separate workflow on workflow_run was the other option; it was dropped because zizmor flags workflow_run as a dangerous trigger and the single workflow keeps needs: [check, e2e] literal. Actions stay on major tags like the rest of the workflow. Token (account-owned): Workers Editor on the recepten Worker, D1 Editor on the recepten database, Zone Workers Routes Write on dirkluijk.nl; no R2, Workers AI, KV or membership rights, because deploying with bindings only needs Editor on the Worker (developers.cloudflare.com/workers/authorization). This replaces the one-deployer rule above: nobody deploys by hand any more, except in an emergency. Because migrations and server code go live as soon as they land on main, Nora reviews server code, migrations and private endpoints before the push to main.

Review (Nora, full) of 8df2d37: the workflow is fine. Important point, fixed: AC 1 and 2 are unchecked until Dirk has created the production environment with its two secrets and a first deploy from CI has run green; AC 2 now names the chosen token scope. Merge only after the environment and the token exist, otherwise the deploy job skips with a notice, the run stays green and main is not live. Suggestions, not done: make the skip a ::warning:: instead of a ::notice::, and note in the README that deploy-production only serializes deploys; re-running an older run on main by hand would deploy older code over newer.

Second round (Vera): the skip without secrets is now a ::warning::, the README says not to re-run an older run on main, and AC 2 names Zone Workers Routes Edit, the dashboard's name for Workers Routes Write. Order: Dirk first creates the production environment with both secrets, then the branch goes to main. Until the first green deploy from CI, the one-deployer rule stays and Dave is the deployer.

First deploy from CI (2026-12-13 21:50, 20:50 UTC): run 49161826881 on 9517607, check, e2e and deploy green. No migrations to apply, version ab05ac6d, custom domain and cron schedule kept, smoke check found 9517607 in the live bundle. The token Dirk created has Workers Editor and D1 Write at account level and Zone Workers Routes Write on dirkluijk.nl; AC 2 says so. From now on main deploys itself after green CI and the one-deployer rule is gone; Nora reviews server code, migrations and private endpoints before the push to main.
<!-- SECTION:NOTES:END -->
