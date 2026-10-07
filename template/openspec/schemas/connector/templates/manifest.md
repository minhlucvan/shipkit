# Manifest

## Plugin

- package name: `@{{project}}/connector-<source>` or `@{{project}}/adapter-<agent>`
- kind: connector | agent adapter
- integration tier: <headless/SDK | GitHub-mediated | cloud webhook> (docs/product/architecture/arch-integration-tiers.md)

## Source and scopes

<The vendor, the API or webhook used, and each auth scope requested. Least privilege: a
scope that no event below needs is removed.>

## Events emitted

<One row per normalized event, and the vendor field each id, `source_ref` and cost is read
from. Cost is labelled actual or estimated.>

| Event | Built from | Cost basis |
|---|---|---|
| | | |

## Limits

<Rate limits, pagination, retention of the vendor's own data, and what happens on a 429.>

## Fixtures

<The recorded payloads under `plugins/<name>/fixtures/`: when recorded, how scrubbed, and
the edge cases covered. A mapping with no fixture is untested.>
