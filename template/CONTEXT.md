# Context: the glossary

**Read this first.** A product models things that the workflow to build it also names, so some words mean two things.
Fill this table in as the collisions appear, and say which one you mean.

| Term | In the product | In our workflow |
|---|---|---|
| **spec** | <the product's own spec artifact, or the feature it describes> | an OpenSpec capability under `openspec/specs/` |
| **run** | <one execution the product performs> | say "test run" for a test |
| **gate** | <a product check a user configures, if any> | `pnpm verify`. Say "the gate" only for ours |
| **skill** | <a capability the product's users load> | `.agents/skills/`: a procedure for agents building this repo |
| **trace** | <a product record, if any> | say "Playwright trace" for a trace file |
| **workflow** | <a product workflow, or a platform one> | say "CI workflow" for GitHub Actions |
| **plugin** | <what a user installs> | a workspace package under `plugins/` |
| **artifact** | <a file the product produces> | a file an OpenSpec change produces |
| **agent** | <the product's own agent, if any> | say "coding agent" for the tool that builds this repo |
| **flow** | a user journey | `flows.md`: the behaviour map and the check that runs it |
| **capability** | a product ability | one spec in `openspec/specs/<capability>/` |

## Naming

- Packages `@{{project}}/<name>`; the repository's own tooling is `@{{project}}/dev-*`.
- OpenSpec changes kebab-case, verb first: `add-history-backfill`, `fix-token-refresh`.
- Capabilities kebab-case nouns: `history-backfill`, `run-receipts`.
- Vault notes use the prefixes in
  [docs/product/rules/docs-frontmatter-schema.md](docs/product/rules/docs-frontmatter-schema.md).
