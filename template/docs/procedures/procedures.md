---
type: moc
title: "Procedures"
aliases: [How-tos, Runbooks]
status: active
tags: [moc, procedure]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Procedures

Step-by-step how-tos for working on {{project}}. People and agents follow the same steps. The rules behind them are in [[engineering]].

## Procedure and skill

Each procedure is carried by one skill in `.agents/skills/` ([[eng-skills]]). They split the work like this:

- **The procedure note** holds the steps and the why. It is the source of truth and is read by people.
- **The skill** holds the same steps in imperative form and links back here. It is what agents load.

When they disagree, fix the procedure first, then the skill, in the same change. `skill-roster` checks that every
procedure in this table names a skill that exists.

## The list

| Procedure | When | Skill |
|---|---|---|
| [[proc-bootstrap-repo]] | Once: create the repo, workspace, OpenSpec and skills | `{{project}}-router` |
| [[proc-change-lifecycle]] | Any feature or behaviour change, idea to archive | `{{project}}-router`, `openspec-*` |
| [[proc-red-green]] | Every implementation task | `{{project}}-tdd` |
| [[proc-add-check]] | A rule needs enforcing, or a defect slipped past the checks | `{{project}}-verify` |
| [[proc-write-e2e-scenario]] | A change touches a user journey | `{{project}}-e2e` |
| [[proc-add-package]] | A change needs a new engine, domain, infra, web or base package | `{{project}}-package` |
| [[proc-add-feature]] | A `feat-*` note becomes code | `{{project}}-feature` |
| [[proc-add-worker]] | A new deployable app | `{{project}}-feature` |
| [[proc-add-connector]] | A new source connector or agent adapter | `{{project}}-connector` |
| [[proc-fix-bug]] | A defect, obvious or not | `{{project}}-bugfix` |
| [[proc-product-manager]] | Research, brainstorm, propose a feature, story, journey or product ADR, or change the roadmap | `{{project}}-product-manager` |
| [[proc-team-run]] | Scouts write findings in parallel, then the product owner grooms them | `{{project}}-groom` |
| [[proc-roadmap-wave]] | Starting from `GOAL.md`: one wave, one change | `{{project}}-wave` |
| [[proc-parallel-wave]] | A wave picks several changes, or review and measurement are delegated | `{{project}}-wave-worker` |
| [[proc-autonomous-roadmap]] | Ship the whole roadmap unattended, a fresh session per wave | `{{project}}-run-roadmap` |
| [[proc-pull-request]] | Landing a wave as a PR instead of on `main` | `{{project}}-pr` |
| [[proc-release-and-deploy]] | Cutting a release, or deploying the Workers to Cloudflare | `{{project}}-pr` |
| [[proc-add-skill]] | Writing or changing a skill | `{{project}}-skill` |

## Writing a procedure

- Frontmatter `type: procedure`, with `skill:` naming the carrier and `trigger:` saying when to use it.
- Numbered steps. Each step is one action with its command, and says what "done" looks like.
- End with **Done when**: the observable state, not "the steps were followed".
- Keep under ~80 lines; link an engineering note for the reasoning instead of repeating it. `friction` counts these
  lines.

## Related
- [[engineering]]
- [[eng-skills]]
- [[docs-writing-rules]]
