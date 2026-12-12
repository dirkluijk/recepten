---
id: TASK-12
title: Reuse importStatements in the fixture seed script
status: To Do
assignee: []
created_date: '2026-12-12T17:49:34Z'
labels:
  - tooling
dependencies: []
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
scripts/seed-sql.ts and worker/db/import.ts each contain their own SQL recorder around insertRecipe. Let seed-sql.ts use importStatements so there is one recorder. Remote D1 now holds the 91 real recipes and the app is the source: never run db:seed:remote or db:import:remote against it without the orchestrator's approval.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 scripts/seed-sql.ts builds its SQL with importStatements from worker/db/import.ts; its own recorder is gone
- [ ] #2 The generated fixture SQL is unchanged (same statements for the same fixtures)
- [ ] #3 README warns that db:seed:remote and db:import:remote overwrite real recipes and need approval
<!-- AC:END -->
