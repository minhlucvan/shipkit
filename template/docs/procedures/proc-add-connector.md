---
type: procedure
title: "Add a connector or adapter"
aliases: [Connector, Adapter, Plugin]
status: active
tags: [procedure, plugins]
created: 2026-10-07
updated: 2026-10-07
confidence: hypothesis
skill: {{project}}-connector
trigger: "A new source connector or agent adapter under plugins/"
---

# Add a connector or adapter

A plugin lives under `plugins/`, imports `@{{project}}/contracts` only, and is the one place a vendor's shapes are
allowed. **Nothing here exists yet**; this is the shape the first connector follows.

1. **Choose the kind.** `connector-<source>` for an inbound source (events out), `adapter-<agent>` for a harness we
   dispatch to (commands in). One plugin is one of the two, never both.
2. **Declare the manifest** as its `manifest.md`: the source, the scopes it needs, the events it emits, the rate
   limits, and the fixtures. A connector name that no manifest row explains is not reviewable.
3. **RED.** A contract test against a recorded payload: a real response captured once, scrubbed of tokens, emails and
   private names, committed under `plugins/<name>/fixtures/` with a `README.md` saying when and how it was
   recorded.
   *Done when:* the parser test fails on the recorded payload and the pasted output is in `verification.md`.
4. **Implement the parse** against `@{{project}}/contracts` shapes. A shape the plugin needs that crosses its boundary
   is defined in `contracts`, not in the plugin.
   *Done when:* `layer-boundaries` reports no import outside `@{{project}}/contracts`.
5. **Credentials.** A plugin receives a scoped credential from the host; it never reads a global secret. Record the
   scope in the manifest and the credential name in the env registry.
6. **Gate.** `pnpm verify`; no live vendor call in a default test, `@live` is manual.

**Done when:** the contract test passes against the recorded payload, the manifest names the scopes and events, and
the plugin imports nothing but `contracts`.

## Related
- [[eng-packages]]
- [[eng-testing]]
- [[proc-change-lifecycle]]
