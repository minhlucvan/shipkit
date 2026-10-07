---
type: moc
title: "Engineering"
aliases: [Engineering docs]
status: active
tags: [moc, engineering]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
---

# Engineering

How {{project}} itself is built: the repository, the engine, the spec workflow, the agent skills, and the proof a change
must carry. Product behaviour lives in [[home]]; the architecture of record is [[architecture]].

A note's `status` says how far it has landed: **active** means the files exist and `pnpm verify` enforces the rules
the note states; **draft** means part of it is still a target.

The repository was bootstrapped on 2026-10-07 by [[proc-bootstrap-repo]]. Product and process notes live here in
`docs/`, which is its own git repository; code, `openspec/` and `.agents/skills/` live in the workspace root.

## The parts

| Part | Note | One line |
|---|---|---|
| Monorepo | [[eng-monorepo]] | pnpm + turbo, one root, `docs/` separate; the layer rule |
| Packages | [[eng-packages]] | the authority: layer stack, name prefixes, inventory, enforcement |
| Features | [[eng-features]] | a `feature-*` package is a contained vertical slice |
| Apps | [[eng-apps]] | thin hosts, the `features.ts` seam |
| Local dev | [[eng-dev]] | pnpm install, the gate, the modules inspector, wrangler when it lands |
| Specs | [[eng-openspec]] | OpenSpec with eight typed schemas; `flows.md` first, `verification.md` last |
| Traceability | [[eng-traceability]] | Goal to roadmap to change to archive: the brief, the sign-off, `wave:start` and `wave:land` |
| Skills | [[eng-skills]] | one roster in `.agents/skills/`; a router skill picks the owner |
| Backlog | [[eng-backlog]] | a blocked change, parked with what blocks it and what unblocks it |
| Lessons | [[eng-lessons]] | what the autonomous run learned, as a 20-row queue it absorbs into the steps |
| Friction | [[eng-friction]] | the numbers that grow with the system, ratcheted, and the tripwires for the rest |
| Proof | [[eng-testing]], [[eng-e2e]], [[eng-gate]] | red before green, pasted; Gherkin that fails when a step is missing |
| Decisions | [[eng-decisions]] | the choices the parked changes wait on |

## The loop in one picture

```
feat-* note ─► propose ─► flows ─► RED ─► specs/design/tasks ─► apply ─► GREEN ─► verify ─► commit ─► archive ─► note
 (product)      (why)    (the check   (pasted)                  (code)   (pasted)  (gate)   (main)    (living spec) (note status)
                          before code)
```

The procedure is [[proc-change-lifecycle]].

## Terms that collide

Several words mean one thing in the product and another in our workflow: **spec** is the Scenespec in the product and
an OpenSpec capability here; **run** is a director turn or a RenderJob in the product and a test run here; **gate** is
a VibeBench gate number in the product and `pnpm verify` here; **skill** is an engine `SKILL.md` the director agent
loads, and the developer skills under `.agents/skills/` for us. The workspace `CONTEXT.md` is the full table.

## Related
- [[procedures]]
- [[architecture]]
- [[roadmap]]
