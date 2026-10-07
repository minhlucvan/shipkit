# Tasks

<!--
The apply phase parses `- [ ] X.Y` checkboxes. A task in prose is not tracked, and a
task in prose is a task nobody can see is unfinished.
-->

## 1. The flow barrier

- [ ] 1.1 Write the check named in `flows.md` and **run it**. Paste the RED into
      `verification.md`. Do not begin 2.x until 1.1 is done.

## 2. Implementation

- [ ] 2.1 <the smallest change that turns 1.1 green>
- [ ] 2.2 A change that draws a board: run the shot, read, diff, fix loop (`{{project}}-board-to-screen`) —
      `design:shot <Board>`, read the pair, `design:diff <Board>`, fix — until the report is under `screens.threshold`
      (or the route row's `maxDiffRatio`) with an empty computed-style diff.
- [ ] 2.3 A change that creates, moves or removes a folder: write its `README.md` — and its `AGENTS.md`
      when it is a group folder — or delete the baseline row it drains (`pnpm check` `folder-docs`,
      `folders.config.json`).
- [ ] 2.4 A change that adds or changes a module: declare its surface — `pages`, `enabledBy`, `requires`,
      `provides`/`contributes` — bind each page in `./web`, keep the route file a ≤ 15-line adapter, and
      hold it with `pnpm check` (`page-registry`, `page-adapter`, `module-enablement`, `extension-slots`).

## 3. Proof

- [ ] 3.1 Run the full selection for this layer and paste the GREEN into `verification.md`.
- [ ] 3.2 Name, in `verification.md`, every check that did **not** run and why.
- [ ] 3.3 Run `pnpm check` and read `directory-width`; name in `verification.md` any directory this change grew past 12 files.
- [ ] 3.4 A change that draws a board: paste `<screens.reportDir>/<Board>.md` and both images into `verification.md`,
      and make the Sign-off row `design:diff <Board>`.
