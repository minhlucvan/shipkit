---
name: {{project}}-connector
description: "Adding a source connector or agent adapter under plugins/: manifest, recorded fixtures, contract tests, mapping to normalized events. Load when integrating GitHub, Linear, CI, Claude Code or another vendor."
---

# Connectors and adapters

Procedure: `docs/procedures/proc-add-connector.md`. Design: `docs/product/architecture/arch-plugin-runtime.md`, `arch-agent-adapter-contract.md`.

1. `pnpm openspec new change add-<name> --schema connector`.
2. `manifest.md`: source, scopes (least privilege), events emitted, limits, integration tier.
3. Record real payloads once, scrub secrets and private names, commit under `plugins/<name>/fixtures/` with a README (when, how).
4. RED: `<name>.contract.test.ts` expects exact normalized events (stable id, `source_ref`, cost labelled `actual` or `estimated`).
5. Implement the mapping as pure functions first, the HTTP/webhook shell second.
6. Edge cases are fixtures: pagination, deletion, force push, missing cost, 429.

A plugin imports `@{{project}}/contracts` only and never writes the graph; it emits events, each a shape defined there once. Tests never call a live vendor (`@live` is manual). `pnpm check` holds the edge with `layer-boundaries`, and `infra-monopoly` keeps Cloudflare types and modules out of the plugin.
