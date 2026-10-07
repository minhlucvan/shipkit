# Product-engineering workspace — agent instructions

This folder (`docs`) is the product-engineering workspace: customer and market **research**, the **documents** that
come out of it, and the notes that describe the product and how it is built.

- `product/` is the product vault: typed, linked notes extracted from the research and PRDs — features, stories,
  journeys, personas, decisions, risks, rules and the roadmap.
- `research/` holds evidence; `prds/` holds decisions.
- `engineering/` and `procedures/` describe how the repository is built and how work is done.
- `.agents/skills/` is the developer skill roster (see [../.agents/skills/README.md](../.agents/skills/README.md)).

## Start here

- **Load the matching skill before producing a deliverable.** Call the skill tool with the exact name first.
- **Deliverables go where they belong:** evidence in `research/`, decisions in `prds/`, typed notes in
  `product/`, process in `engineering/` and `procedures/`.
- **The repository rules win.** `pnpm check` reads this tree: front-matter, wikilinks, the roadmap format and the
  folder contract. Run `pnpm check` after writing.

## Working agreement

### Research standard
1. **Primary sources beat summaries.** Prefer filings, pricing pages, docs, changelogs, job posts and direct quotes.
2. **Every external claim carries a source and an access date.** Inline links, and a `## Sources` section.
3. **Label the epistemic status**: `[Fact]`, `[Inference]`, `[Open question]`. Never blend a guess into a fact.
4. **No invented numbers.** If a metric is unknown, write `unknown` and name the fastest way to get it.
5. **Time-stamp the market**: `As of: YYYY-MM-DD` at the top of every scan.

### Writing standard
- Every note opens with front-matter: `type`, `title`, `status`, `tags`, `created`, `updated`,
  `confidence` (see [product/rules/docs-frontmatter-schema.md](product/rules/docs-frontmatter-schema.md)).
- Requirements are testable statements; success metrics carry a baseline, a target and a window.
- **Extend, don't duplicate.** Update an existing note and bump `updated`; append to research notes with a dated
  heading, never rewrite them.
- Link notes with wikilinks; `docs-links` fails a broken one.

### File conventions
- Research: `research/YYYY-MM-DD-<slug>.md`.
- PRD: `prds/PRD-YYYYMMDD-<slug>.md`.
- Product note prefixes and the roadmap format: [product/rules/docs-frontmatter-schema.md](product/rules/docs-frontmatter-schema.md).

## Repository rules

- **Commit in small, meaningful chunks**; the repository is the audit trail for decisions.
- **Procedures carry the steps** ([procedures/procedures.md](procedures/procedures.md)); a skill that disagrees with
  its procedure is fixed in both, procedure first.
