# Existing projects

shipkit can take over a repository you already have. Nothing inside it is moved, rewritten or committed until the
team has learned it and you have given it work.

## Adopt one repository

```bash
node shipkit.mjs --adopt ../legacy-app
```

This makes `../legacy-app-team`, a team folder beside your repository, and links the repository in as
`repos/legacy-app`. The kit detects the stack's commands (test, lint, types) and source folders into
`team/rules/legacy-app.json`. Nothing in `../legacy-app` changes.

## Several repositories, one team

```bash
node shipkit.mjs ../crm --name crm --link ../crm-web --link ../crm-api
```

Each linked repository keeps its own history and its own rules. The checks, the floor and the diff of a ticket work
per repository, and the checker starts every app together.

## What the team does first

The agenda's first item is `/learn`:

1. **Map the code** into layers (contracts, core, adapters, surfaces), written to `team/knowledge/map.md`.
2. **Baseline the debt.** Existing code that breaks the layer rules is recorded once, with your confirmation
   (`./kit check --adopt --repo legacy-app`). From then on debt may only shrink, and new code may not copy it.
3. **Learn what the code cannot say.** Tickets, chats and email reach the team through Claude's connectors. The team
   distils them into short notes in `team/knowledge/`, each with its source and a date to recheck it.

Specs grow only where work happens. A ticket that touches a flow first writes down how that flow behaves today,
then its change. Nobody writes a big spec of the whole system up front.

## Give it work

```
/ask here is what I want next: <goal, a ticket, or "the Jira project X: work the backlog">
/loop /lead
```

## Link a repository later

Linking reaches outside the team folder, so it is yours to do:

```bash
./kit repo link api ../crm-api --kind code
```

The team can create new repositories itself (`./kit repo new web --kind code`) inside `repos/`.
