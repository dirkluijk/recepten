---
id: TASK-22
title: 'Content review: suggest small tips and improvements per recipe'
status: To Do
assignee: []
created_date: '2026-12-12T20:53:08Z'
updated_date: '2026-12-13T08:09:54Z'
labels:
  - content
dependencies: []
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Walk through the content of all recipes and let an agent propose small improvements: clearer steps, missing quantities or units, useful tips, typos and inconsistent wording. Nothing changes without approval by Dirk or Mira.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Every recipe is reviewed and proposals are collected per recipe in one readable report
- [ ] #2 Proposals are small and concrete (step wording, missing amounts, tips, typos), not rewrites
- [ ] #3 Dirk or Mira approves or rejects proposals; only approved ones are applied through the API or editor
- [ ] #4 No recipe data changes without approval
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Review completed on 13 December 2026 at 01:45 CET (00:45 UTC). All 92 recipes from the read-only live API have been reviewed. The Dutch report is saved as recipe-review.md in the PRV-10 mission home and shown in the Receptreview panel. It contains 107 unchecked proposals and 14 recipes marked niets, plus safety proposals for #80 and #81 (heating a closed can of condensed milk). No recipe data was changed. Dirk and Mira's review and decisions are pending.
<!-- SECTION:NOTES:END -->
