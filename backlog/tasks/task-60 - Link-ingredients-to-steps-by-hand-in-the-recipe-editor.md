---
id: TASK-60
title: Link ingredients to steps by hand in the recipe editor
status: To Do
assignee: []
created_date: '2026-12-14T12:25:20Z'
labels:
  - app
dependencies: []
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
After TASK-55 cook mode links about 90% of ingredient rows to a step automatically. The rest needs a person: steps that use a collective word ('de kruiden', 'de groente', 'de likeuren') for specific ingredients, steps that name only the first part of a compound ('bouillon' for a bouillon cube), recipes with more than one 'the other ingredients' step, dry or wet ingredients that are not on the fixed lists, 'the ingredients for the ...' without a matching group, synonyms, rows that hold several ingredients, and ingredients that no step names. In the recipe editor an editor can pick, per step, which ingredients it uses; those choices win over the automatic links. Optional extension: AI suggestions per recipe for the unlinked rows that an editor approves, as in TASK-22.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 In the recipe editor each step can be given ingredients by hand
- [ ] #2 Links set by hand are stored with the recipe and win over the automatic ones in cook mode
- [ ] #3 The editor shows which ingredients no step uses yet
- [ ] #4 Optional: AI suggestions for the unlinked rows, approved by an editor
<!-- AC:END -->
