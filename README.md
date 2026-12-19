# shipkit

An autonomous software team in a folder. You are the product owner: you give the idea, try what is delivered and
say what is wrong. The team does the rest (research, architecture, UI, code, tests, review) inside budgets and
gates you can read, and asks you only what is yours to decide.

```bash
node shipkit.mjs ../my-app --name my-app --pack node     # a team folder and its first code repo (packs: node, python)
node shipkit.mjs --adopt ../existing-repo                 # a team folder beside a repo, linked, nothing in it changed
node shipkit.mjs --update ../my-app                       # take a new kit version
```

A project is a team folder (`CLAUDE.md`, `./kit`, `product/`, `team/`) plus `repos/`: everything the team makes,
one git repository each, with a kind (code, prototype, design, doc). Then open the team folder in Claude (the desktop Code tab, Cowork, or `claude` in a terminal):

```
/ask here is my idea: <what you want built, for whom, what good looks like>
/loop /lead
/ask brief me
```

Node 20 or newer, nothing else (`./kit browse`, the judge's headless browser, needs Node 22 and Chrome).
[SHIPKIT.md](SHIPKIT.md) explains how it works; [CHANGELOG.md](CHANGELOG.md) lists the versions.

| Folder | Holds |
|---|---|
| `shipkit.mjs` | create, adopt, update |
| `seed/` | the team folder every project starts from: `./kit`, the skills, the constitution; repo templates in `seed/.kit/repos/` |
| `packs/` | a stack's starter code, commands and tools (node, python) |
| `test/` | the kit as a user gets it: new team folders per pack, repos of every kind, adopt, update |

```bash
npm test      # the kit's own tests, then fresh projects per pack, adopt and update
```
