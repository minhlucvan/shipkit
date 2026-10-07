---
type: procedure
title: "Scout and groom"
aliases: [Team run, Groom]
status: active
tags: [procedure, product]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-groom
trigger: "Scouts write findings in parallel, then the product owner grooms them"
---

# Scout and groom

Parallel research, then one writer. Scouts look; the groom decides, and only the groom writes the roadmap.

1. **Frame the question** in one sentence, and split it into independent threads that do not share a source.
2. **Run the scouts in parallel**, one per thread. Each returns a short finding: the claim, its evidence with a link
   and an access date, its epistemic label (`[Fact]`, `[Inference]`, `[Open question]`), and what would change the
   recommendation. A scout writes only its own note under `docs/research/`.
3. **Groom.** One writer — the product owner — reads the findings and decides: a feature note, an ADR, a roadmap
   change, or nothing. Conflicting findings are recorded as a question with an owner, not averaged away.
4. **Write the outcome** into the vault: the `feat-*` note, the `rm-` note and the milestone's changes list. One
   writer keeps the links coherent ([[eng-traceability]]).
5. **Rebuild and check.** `pnpm build:tracker` then `pnpm check`; commit in the docs repository.

**Done when:** every scout's finding is either adopted into a note or named as an open question with an owner, and the
roadmap covers the outcome.

## Related
- [[proc-product-manager]]
- [[roadmap]]
- [[eng-traceability]]
