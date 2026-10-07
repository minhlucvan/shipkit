---
name: {{project}}-groom
description: "Grooming the team's findings into ranked roadmap items: the triage rubric, ranking by user value, MVP fit and cost, vision upkeep, and the web research the landscape notes need. Load for a groom pass."
---

# Groom the findings

The groom runs serially between waves, after the scouts. It turns open findings into ranked roadmap items, or closes
them, and keeps the vision notes true to what was decided.

## The rubric

- **Accept** when the finding names a surface the product promises, carries evidence, and a change can close it.
- **Defer** to `docs/engineering/eng-backlog.md` when it is real but not on this phase.
- **Close** when the evidence does not hold; say why in the finding.
- Rank by user value first, then MVP fit, then cost; a tie goes to the smaller change.

## What the groom writes

- `docs/product/roadmap/rm-*` and the milestone listings, with `rank`, `depends_on`, sections and `touches`.
- A finding's status, and the vision notes the decision moved (features, stories, journeys).
- The landscape notes the finding rests on, using web research where the claim is about the market.

## The rules it holds

- One change owns one capability, and `touches` are disjoint so a wave can plan.
- A parked item names its blocker; a route, not a wish.

## Related

- `docs/procedures/proc-team-run.md`
- `.claude/agents/product-owner.md`
- `docs/product/roadmap/roadmap.md`

