# app

The product's code, in four layers. The team folder's `team/rules/<repo>.json` declares them and `./kit check` enforces them: a layer
imports only the layers listed under "may imports".

| Layer | Owns | May import |
|---|---|---|
| [contracts](contracts/README.md) | types, schemas, event shapes: the one home of every shared fact | nothing |
| [core](core/README.md) | the product's rules, pure | contracts |
| [adapters](adapters/README.md) | I/O: database, files, external APIs, the clock | contracts, core |
| [surfaces](surfaces/README.md) | UI, API routes, CLI: thin, they compose | contracts, core, adapters |

The stack (language, framework, test runner) is chosen per project. Once it is, put its lint, type and test
commands in `team/rules/<repo>.json` "commands" so `./kit check` runs them, and name the first good file of each kind
in "exemplars" so the next one copies it.
