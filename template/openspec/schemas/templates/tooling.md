# Tooling

<!--
The `dev` schema's own artifact: what a change to the repository's own tooling moves. One row per command a
caller types, before and after; every package the change adds or removes; and every name it deletes, because a
tool that keeps an old command beside a new one is two tools. A change that moves no command surface has nothing
to record here and is a `core` change, not a `dev` one.
-->

## Command surface

What a caller types today, and what they type after this change. A command that keeps its name but changes what
it prints or fails on is not "same".

| Command | Before | After | Same? |
|---|---|---|---|
| | | | |

## Packages added or removed

| Package | Layer | Owns | Called by |
|---|---|---|---|
| | | | |

## Vocabulary deleted

<Names, files or commands this change removes, and what a reader should use instead. Write `none` when nothing
is removed — a change that only adds is a change whose cost has not been paid yet.>

## What this leaves open

<What the next migration still has to move, and the change that owns it. A `dev` change that leaves the domain
larger than it found it says so here.>
