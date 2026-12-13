---
id: TASK-33
title: Remove a family member's name from the public git history
status: Done
assignee: []
created_date: '2026-12-13T00:24:45Z'
updated_date: '2026-12-13T18:46:54Z'
labels: []
dependencies: []
ordinal: 31000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The repo is public. A child's first name was hardcoded (TASK-27) and is still in older commits. Options: rewrite history with git filter-repo and force push main (re-clone worktrees), or make the repo private. Decision by Dirk.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Decision recorded (rewrite or private)
- [x] #2 Name no longer findable in the public repo
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Decision: rewrite the history (Dirk agreed, via Vera, 2026-12-13). Run by Dave after Vera's signal.

1. Freeze: nobody pushes to the repo from the signal until step 7 is done.
2. Fresh mirror: git clone --mirror https://github.com/dirkluijk/recepten.git into a temp folder.
3. git filter-repo --replace-text and --replace-message with two small replacement files kept in the mission home (history-rewrite/), not in the repo: the code constant becomes a neutral test name, the backlog wording becomes 'voor iemand', and the one commit subject that has the name gets the same wording. Literal replacements only, so no other text (such as package-lock hashes) changes.
4. Verify in the mirror: git log --all -p and all commit messages have no whole-word match of the name; main differs from the old main only in the TASK-27 text (a dry run on 2026-12-13 01:3x gave exactly that, and the same for branch recept-laatst-gegeten).
5. Check out the rewritten main and run the prepush check.
6. Force push the branches from the mirror: main and recept-laatst-gegeten (rewritten in the mirror, so no rebase needed). refs/pull/1 is read-only on GitHub; it is the scaffold PR from before the name and is not affected.
7. Local clones and worktrees (recepten, recepten-dark-theme, recepten-import, recepten-inspiratie26 share one repo): fetch, reset clean worktrees to the new origin branches, rebase unpushed work with rebase --onto, delete stale local branches that hold the old history (inspiratie, inspiratie-26, inspiratie-review, vriezer-groepen, menu-w2-4 and older merged feature branches), then git reflog expire --expire=now --all and git gc --prune=now.
8. Tell the crew: re-fetch and reset before any new push, or the old history comes back.

Limits: GitHub keeps old commits reachable by their SHA until its own cleanup; to purge those cached views, Dirk can ask GitHub Support. Code search only indexes the default branch, so the name is not findable there after step 6. CI and deploys are not affected: migration file names and the app code do not change, only the TASK-27 text.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Decision: rewrite. The history was rewritten and force pushed on 2026-12-13. Verified on 2026-12-13 at 19:4x that the history of origin/main and all local branches have no whole-word match of the name; the only hit is a false positive in a package-lock integrity hash. Dirk confirmed it is not findable on GitHub. Optional follow-ups: ask GitHub Support to purge cached old SHAs (Dirk's call), and run git reflog expire and git gc in local clones.
<!-- SECTION:NOTES:END -->
