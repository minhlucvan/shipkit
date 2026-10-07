# <change-id>

## Why

<1–2 sentences: the problem or opportunity, and why now.>

## What changes

- <bullet: the observable change. Mark a breaking one **BREAKING**.>

## Capability

<The kebab-case capability this change creates or modifies, e.g. `session-ownership`.
One change owns one capability. Leave blank only when this type has no specs artifact.>

## Product note

<The `feat-*` or `us-*` note in docs/product/ this change implements, as a wikilink. On
archive that note's status is updated. Write `none` for a core change.>

## Sibling changes

<Changes this one depends on, or that depend on it. A flow that stays `@known-issue`
names the sibling that turns it green here. Write `none` when there are none.>

## Touches

<The paths this change edits: packages, apps, plugins, files. One per line, no globs. A parallel wave uses this
to decide what can ship beside it, so name every directory the change writes, and nothing it only reads.
Write `none` for a change that edits only its own change directory.>
