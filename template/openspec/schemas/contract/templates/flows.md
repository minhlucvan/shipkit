# Flows

The behaviour map. **A check written after the code proves the code passes it, not that it
would have caught the code being wrong.** This file exists before the code does.

## Behaviour this change is proven by

<One line per observable behaviour: what a caller or a user can see, in plain language.>

## The check that runs it

- **Selection:** `<the exact command, copy-pasteable>`
- **Mode:** unit | worker | contract | bdd | manual

<One entry per check. A behaviour with no check is named in the next section, not left out.>

## Claims no automated mode observes

<Every claim above that no automated selection covers, and the described manual run that
does. Write `none` when there are none — never leave this section out, because an empty
section reads as "I did not look".>

## Sibling changes that turn a PENDING check green

<For each check that is written but not yet green: the tag that marks it (`@known-issue`)
and the change that turns it green. Write `none` when every check is green.>
