# shipkit: instructions for agents working on the kit

This repository is the kit. Its product is `seed/` (what every project gets), `packs/` and `shipkit.mjs`.
A team improves the kit from its own team folder, `shipkit-team/` outside this repository, where this repository is
linked as the code repo `repos/shipkit`. Nothing of the running kit lives here, so its guardrails never block work
on `seed/`.

## Rules

- **A change is done when a fresh project works.** `npm test` runs the kit's tests and then creates team folders
  with every pack, makes repos of every kind, adopts a repo and updates a folder, each checked green. A change that only looks right is not done.
- **The running kit is a release, not the source.** The team runs `.kit/` and `./kit` in its team folder, installed
  from the last release with `node shipkit.mjs --update <team folder>`. It changes `seed/.kit/` here, never the copy
  it runs under: a loop never edits its own guardrails. A new version goes live only when the owner runs the update.
- **Zero dependencies.** `./kit` and `shipkit.mjs` use Node's standard library only; packs too.
- **Slim by rule.** The caps in `seed/team/config.json` hold for the kit itself: nine skills, 200 lines a skill,
  150 lines of constitution. A new rule, skill or document replaces one.
- **No product content in the seed.** `{{name}}` and `{{title}}` are the only placeholders; an example that names a
  real product is a bug.
- **Every release** bumps `seed/.kit/VERSION` and `package.json`, and adds a `CHANGELOG.md` section that says what a
  project gets from `--update`.
