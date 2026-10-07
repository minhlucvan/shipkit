# {{project}}

<One paragraph: what this is, who it is for, and what it is not.>

This repository is the pnpm + turbo monorepo: the product (`apps/`, `packages/`, `plugins/`), the repository's own
tooling (`packages/dev-*`), the spec workspace (`openspec/`) and the developer skills (`.agents/skills/`). The
process notes, the procedures and the product vault live in `docs/`.

## Start

```bash
pnpm install
pnpm check          # the repository's invariants
pnpm verify         # the whole gate: lint, typecheck, check, test, specs
pnpm build:tracker  # regenerate the roadmap tracker from docs/product/roadmap
pnpm tracker:next   # what is eligible now
```

Autonomous run: [proc-autonomous-roadmap](docs/procedures/proc-autonomous-roadmap.md) and next door
[docs/engineering/eng-dev.md](docs/engineering/eng-dev.md). Agent contract: [AGENTS.md](AGENTS.md). Terms:
[CONTEXT.md](CONTEXT.md).
