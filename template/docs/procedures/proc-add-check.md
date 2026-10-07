---
type: procedure
title: "Add a repository check"
aliases: [New check, Guard]
status: active
tags: [procedure, dev]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-verify
trigger: "A rule needs enforcing, or a defect slipped past every check"
---

# Add a repository check

A rule that only a reviewer remembers is not a rule. A check is code in `packages/dev-checks` that fails the gate
when the rule is broken, and it carries its own test.

1. **Write the rule as a sentence** a reader can disagree with, and the observable state that proves it. "A file
   under `scripts/` is a shim" is a rule; "keep things tidy" is not.
2. **Decide the mode.** `block` when a violation is always wrong; `warn` when the evidence is not yet decisive.
   The warn count is itself ratcheted ([[eng-friction]]).
3. **RED.** Add the check in the right folder (`structure/`, `docs/`) and register it in
   `packages/dev-checks/src/registry.ts`. Run `pnpm check --only <name>` over a tree that breaks the rule and
   paste the failing output into `verification.md`. A check with no failing fixture is a check nobody has seen work.
4. **Write its blind spot.** Every check reports what a green result does **not** prove. An honest blind spot is part
   of the check, not a comment beside it.
5. **GREEN.** Fix the tree (or add the baseline row the check reads), re-run, and paste the passing output under
   `## GREEN`. The whole `pnpm check` must report one more check than before and no new findings.
6. **Test the check.** A unit test over a throwaway tree, beside the check or under `scripts/` when it spans
   packages, so the rule cannot silently stop working.
7. **Gate.** `pnpm verify`.

**Done when:** `pnpm check:list` names the new check with its blind spot, its test fails when the rule is
broken, and `pnpm verify` is green.

## Related
- [[eng-gate]]
- [[eng-dev]]
- [[eng-friction]]
- [[proc-change-lifecycle]]
