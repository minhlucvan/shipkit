# @{{project}}/contracts

## What this is

Layer **L0**: the shapes, ports and events that cross a package, process or runtime boundary, defined once. A shape
that crosses a boundary is a zod schema here with its inferred type and a parse test of a valid and an invalid example,
and it lands before any consumer ([[eng-packages]]). Nothing is defined here yet: a shape arrives with the change that needs it, and the barrel is append-only so parallel
changes do not conflict.

## Where to start

- `src/index.ts` is the public surface; one file per area beside it.
- A UI-only prop stays local; only a shape that crosses a boundary belongs here.
- The owner skill is `{{project}}-package`.
