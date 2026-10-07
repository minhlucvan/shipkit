# Diagnosis

## Root cause

<The mechanism, not the location. "Missing null check" is a location; "the session is
created before ownership is granted, so a concurrent read sees it unowned" is a cause.>

## Evidence

```
<pasted: the trace, the log line, the failing assertion>
```

## Why the check did not catch it

<For every defect that reached a person: the check that should have failed, and why it did
not. If no check existed, that is the finding — the fix is not complete until the check
does.>

## The failing test

- **Selection:** `<exact command>`
- **RED:** <pasted, before the fix>
- **GREEN:** <pasted, after>

## Blast radius

<Other code paths with the same mechanism. A bug fixed only where it was reported is a bug
that will be reported again.>
