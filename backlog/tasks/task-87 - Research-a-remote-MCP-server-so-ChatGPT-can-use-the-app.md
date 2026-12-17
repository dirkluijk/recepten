---
id: TASK-87
title: Research a remote MCP server so ChatGPT can use the app
status: To Do
assignee: []
created_date: '2026-12-17T08:23:02Z'
labels:
  - shaping
dependencies: []
ordinal: 87000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A remote MCP server for the recipes app, so ChatGPT and other clients can use it as Dirk, authorised with OAuth. Possible tools: search and read recipes, read and plan the week menu, freezer, ideetjes, add a comment. Research first (Sjoerd is on it), then a shaped scope with Nora's review.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A research note covers current ChatGPT connector and MCP support and its auth requirements, Cloudflare Workers MCP and OAuth options, and how they fit better-auth
- [ ] #2 A shaped scope lists the tools, read and write scopes, token lifetime and revocation, and what stays out
- [ ] #3 Nora reviews the scope (private endpoints, tokens, write scopes) before any build task is made
<!-- AC:END -->
