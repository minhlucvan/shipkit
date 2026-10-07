# Contract

## Exports

<One row per public export: what it promises, and what it explicitly does not.>

| Export | Promises | Does not promise |
|---|---|---|
| | | |

## Shared shapes

<The shapes this change adds or changes in `@{{project}}/contracts`: each one, who consumes it, and whether the change is additive or breaking. Write `none`
when nothing crosses a package, process or runtime boundary. A UI-only prop or a package's private type is not a shared shape.>

| Shape | Consumers | Change |
|---|---|---|
| | | additive / breaking |

## Inputs and invariants

<What a caller must guarantee. Each invariant names the check that holds it, or it is a
comment.>

## Errors

<Every failure a caller can observe, and whether it is retryable. An undocumented throw
is an API change waiting to happen.>

## Permissions

<For anything that reads or writes project data or credentials: which workspace may see
what, and where the check lives. "The caller checks" is a gap, not a design.>

## Compatibility

<What may change without a major version, and what may not.>
