---
id: TASK-33
title: Remove a family member's name from the public git history
status: To Do
assignee: []
created_date: '2026-12-13T00:24:45Z'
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
- [ ] #1 Decision recorded (rewrite or private)
- [ ] #2 Name no longer findable in the public repo
<!-- AC:END -->
