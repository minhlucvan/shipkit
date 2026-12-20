# Changelog

Each release names what a project gets from `node shipkit.mjs --update`. Newest first.

## 2.9.12 (2026-12-20)

- **A passing error no longer stops your team for the night.** After a failed run, `kit run` tries again on its own:
  an hour later, then after 2 and 4 hours, then every 8. A try that works carries on quietly; one that fails doesn't
  tell you again. A driver that keeps failing costs about 6 runs a day and one notice. While it's stopped, the portal
  shows it under "Waiting for you" with the time of the next try. `./kit run --retry` still tries at once.
- **A stuck team says so to cron.** When a run leaves the team stuck, it prints "stopped: the team is stuck" and exits
  non-zero, the first time too.
- **Saying you worked isn't work.** A cycle that logs a stage but changes nothing now counts as idle, so it goes stuck
  after two cycles instead of spending every cycle you gave it. Commit what you made: uncommitted work doesn't count.

## 2.9.11 (2026-12-20)

- **A failed run stops costing you on every call.** When a headless run fails (an empty provider balance, a judge
  that fails to run), `kit run` starts nothing more, from cron or by hand, until you fix it and run
  `./kit run --retry` once. If the retry fails too, nothing more runs and you aren't told twice. `--retry` is your
  one-off after a fix; don't put it in cron.
- **A loop that logs nothing goes stuck.** A cycle that ends without logging counts as an idle one, so a silent
  driver stops after two cycles instead of spending every cycle you gave it.
- **Writing a design is progress.** A cycle that commits its bet's own research or design doc is no longer counted as
  stuck. Uncommitted edits, and inbox or bet shuffling, still are.
- `./kit -h` prints the help, and `./kit role` says when no session in the folder has a role.

## 2.9.10 (2026-12-20)

- **A failed product round gets played again after the rework, with no session open.** Once the team has changed
  your app (anything in `repos/`) since the failed round and the code reviewer has passed the change, `kit run`
  plays it again before the next cycle. A team note or design doc alone doesn't count, and a code fail on the
  rework sends the team to fix it, not to pay for another review. Until that round, the team starts no new bets,
  opportunities or weekly passes.
- **A stuck Chrome no longer hangs `kit check` or the judge.** Every browser step has a 30 s limit, after which it
  says "Chrome stopped answering after N s", as a browser problem, not your app's.
- **Raising the budget gets a budget-stopped team going again.** When the daily budget stopped the work, the stop
  says "raise the budget in team/config.json", and your raise ends it; any other stop still points at /ask.

## 2.9.9 (2026-12-20)

- **Only your own /ask session can relay your words.** Recording your decision or idea "from chat" (`--via-chat
  --quote`) is refused in kit run's cycles, judge runs, swarm workers, and any session that hasn't registered as
  ask; /ask registers itself (`./kit role ask`), and no other role can become ask. The quote must be the whole of
  one message you typed, at least a sentence, or your latest message in that /ask session (so "yes" or "go" works
  right after the question).
- **`kit run --cycles N --dry-run`** says what the cycles would do and starts nothing.
- **The agenda wins over the last cycle's note.** After you raise the budget, a note that said "budget spent, next
  day" is flagged as stale and the team follows the agenda's rows.
- **The kit's tests clean up after themselves.** Every test removes its temporary project, pass or fail; before,
  each `kit check` could leave about 100 folders in your temp folder.

## 2.9.8 (2026-12-20)

- **A stuck loop can no longer keep itself "moving" with its own paperwork.** Items the loop files and closes, outbox
  items it files and withdraws, and bets it makes and drops no longer count as progress; a `--source` label no
  longer makes an item the owner's. Closing older work, or the owner's proven items and decisions, still counts.
- **A product judge that succeeds clears an earlier failed-run stop**, and a judge failure is named as the judge's.
- Known gaps: an agent can still write an owner-proven inbox item through `--via-chat` with a short quote (I-74,
  B-20261220-09); `kit run --cycles N --dry-run` still starts real cycles (I-72).

## 2.9.7 (2026-12-20)

- **`kit run` judges your reviewed work itself.** When a bet has passed code review, `kit run` runs the product
  judge in its own process before the next cycle, so an unattended project reaches a product verdict. One round per
  run; `--dry-run` says it would judge. The cycle still cannot record a verdict.
- **`kit test --repo R`** runs a repo's own declared test command, for specialists who have no other test route.
- **"The team is stuck" no longer fires on healthy work.** Only ticks that changed nothing count (no commit, no bet
  moved, no verdict, nothing closed); play's rounds never count. The brief names the stuck loop and clears when its
  work leaves the agenda, and a repeated stop says "already told the owner".
- **`kit run` checks its arguments first.** An unknown flag, a stray word, or a bad `--cycles` or `--budget` prints
  the usage and exits 2 before anything is paid for; `--help` prints it and exits 0.
- **No paid cycle before your interview.** With only the kickoff interview waiting, `kit run` starts nothing, books
  nothing, and tells you to run `/ask kickoff`.
- Known gap: `kit run --cycles N --dry-run` still starts real cycles (I-72).

## 2.9.6 (2026-12-20)

- **`kit check` no longer goes red because Chrome is slow to start.** It waits up to 60 s for the browser and says
  "waiting for Chrome to start…" once while it does. A Chrome that never opens is named as the browser not starting
  ("Chrome did not start in 60 s: the machine is busy, or Chrome is missing or broken"), not as a failure of your app.
  Check still fails in that case; nothing it verifies was loosened.

## 2.9.5 (2026-12-20)

- **Only a real change ends "the team is stuck".** It ends when the stuck work leaves the agenda or when you answer
  in `/ask`. A note an agent files (a "kit bug", a steer) no longer clears it or restarts paid cycles.
- **`kit run` says plainly why it stopped.** A stuck stop prints "stopped: the team is stuck", says it told you, and
  exits non-zero, so cron can tell it from a finished run. A model that cannot start says it is not on PATH (or not
  found), with how to fix it. A run that never started costs nothing and is not counted. No "undefined" in its output.
- **The portal says when the team waits for you.** While the kickoff interview is pending it says so, instead of
  "the team is working".
- **`kit browse --out` keeps an absolute folder as given.**
- **Known gap, unchanged from 2.9.4:** your word clearing a stuck loop has no automated test yet (B-20261220-09,
  test 11).

## 2.9.4 (2026-12-20)

- **A signed-off kickoff stays signed off.** Closing the approved kickoff request (`outbox done`) no longer reads as
  "came back: rework the proposal", so building can start (B-20261220-16). A kickoff you sent back still says rework.
- **When the team is stuck, you are told.** After two cycles in a row cannot move the same work, the bell rings once
  ("The team is stuck: …"), the portal's banner says so, `kit brief` says the loop is stuck, and `kit run` starts no
  more paid cycles. It ends when the cause is fixed or when you answer in `/ask`. Only your own checked words count:
  an agent's note or a label never clears it.
- **No more silent stops.** A headless run whose model cannot even start (for example `claude` not on PATH under
  cron) rings and shows like a failed run, and a new stop after a recovery rings again.
- **A fresh project's portal says what to do first:** a "Start here" card for the kickoff interview, "the team is
  working" only when a loop ran today, and new items listed first.
- **Known gap:** your word clearing a stuck loop has no automated test yet, and play cannot play it; the kit's guard
  refuses the fake transcript such a test needs. It lands with B-20261220-09 (test 11). A fixed cause, the other way
  out, is tested.

## 2.9.3 (2026-12-20)

- **A release reaches you only through `kit deliver`.** `outbox add --kind release` takes the same check as
  `kit deliver`, and is refused for a bet that does not exist. "The judge played it first" appears only when the
  judge's product pass is recorded; otherwise the bell says "Reviewed and checked".
- **A provider failure is told, not silent.** When a headless run fails (for example an empty account at the model
  provider), the bell rings once and the portal's banner says headless runs stopped and what to do. `kit brief`
  says so too, also while interactive cycles keep working. The stop clears when a run works, or when you change the
  setup that failed.
- **The stop banner reads well on a phone, in dark mode too**, and "the team is working" is hidden while stopped.
- **A notification names what is new**, and new items carry a "new" mark in the portal. `kit run --dry-run` never
  rings. `kit scorecard` writes its lessons in words.
- **The kit's own tests can no longer spend money or flake on the clock or a busy port.** Under the test runner,
  starting the real model is refused unless a test asks for it by name; a test's "today" is pinned; each test
  project's app gets a free port. Before this, a test crossing midnight could start a real paid run, and a test
  project could land on a port another app on the machine already held (I-20).
- **Known unknown:** one full test run of this release candidate failed once (100 of 101) at 08:50 local, and its
  output was not kept. The port clash above fits it but was not proven to be it. 100 runs after the fixes are the
  evidence this release ships on (team/judge/rc-1/README.md).
- From `--update`: nothing to do.

## 2.9.2 (2026-12-20)

- **The doorbell rings once per cycle.** Everything filed in a cycle is told in one notification at its end
  (`kit loop log`, or the end of each `kit run` cycle), naming how many things wait. A stop rings at once: the day's
  budget spent, or a protected file (the vision, the config) with an uncommitted edit, once per file.
- **Every link lands somewhere real.** The portal has an anchor for each waiting item, for "Waiting for you"
  (`#turn`) and a stop banner (`#banner`) whenever the team has stopped, saying why and what restarts it. The
  notifications say "Open the portal".
- **`kit run` prints what it told you**, so a headless run shows a stop even where desktop notifications cannot.
- **Costs read the same everywhere.** A row from a non-Claude model never says "Claude prices"; dollars per accepted
  feature now count all of the team's spend, including spend not booked to one bet.
- From `--update`: `.kit/state/notified.json` takes a new shape; an old one is read as it is.

## 2.9.1 (2026-12-20)

- **Fixed: a cost row now shows every token it was priced from.** The tokens in each `team/ledger/cost.jsonl` row
  left out work done by sub-agents, while its dollar figure counted it, so anything re-pricing a row from its tokens
  (a bench, a check) came out too low. The dollars were right; now the tokens match them.
- From `--update`: nothing to do.

## 2.9.0 (2026-12-20)

- **A doorbell.** One desktop notification when something waits for you, worded for what it wants: "Ready to
  try: <title>. The judge played it first.", "Screens to look at before they are built: <title>.", "Your call:
  <question>. The team recommends: <answer>." Several at once come as one ("3 things wait for you: 2 to look at,
  1 to decide"), nothing rings twice, and a day's budget stop rings once per cap. A notification cannot carry a
  link on macOS, so each one names a small page that opens your portal at that thing. Nothing rings for work that
  needs nothing from you.
- **Cheap models are priced right.** A run on a model other than Claude (DeepSeek, for example) is billed from its
  tokens at the prices in your config, not at Claude's prices (it was 44 times too high). A model with no price is
  logged at the reported figure with a note saying so, never at $0. `team/config.json` "prices" sets your own;
  the defaults include DeepSeek's.
- **Spend is no longer booked to the wrong piece of work.** With several pieces of work in progress, a session's
  spend goes to no single one and says "several bets in progress: not split", instead of all of it landing on
  whichever came first. A session's spend is no longer counted twice when its note was longer than usual.
- **Fixed: a new repo could stop the loop for good.** `./kit repo new` left the protected `team/repos.json`
  uncommitted; a cycle cut off right after it stopped every later cycle until a person committed it. The kit now
  commits exactly the registration it writes, at once, and refuses if `team/repos.json` already has someone's
  uncommitted edit.
- From `--update`: nothing to do. To price a model of your own, add it to `team/config.json` "prices" as
  `[input, output, cache read, cache write]` dollars per million tokens.

## 2.8.0 (2026-12-20)

- **Answer in your own words, with no request numbers.** "go with A", "it's good", "no: the tiles are too small".
  `/ask` works out which request you mean, and asks by name only when two could fit. The portal shows answers the
  same way.
- **Safer than before.** A decision from chat used to need the request's id in the quote, which any agent could
  type. Now the kit checks the quote against what the owner actually typed in this folder's Claude Code chats
  in the last day, and the guard refuses commands that point the kit at other chat files or write into them.
- **`/ask kickoff`** starts a project (it was `/ask interview me`).
- From `--update`: the new `/ask` skill and the check. Nothing to do.

## 2.7.1 (2026-12-20)

- **Fixed: two kit folders never reached git.** The build skill (`.claude/skills/build/`) was hidden by a common
  global gitignore line, `build/`. The repo templates (`.kit/repos/`) were hidden by the kit's own unanchored
  `repos/` line. A clone of shipkit lacked both, and team folders never committed them.
- `.gitignore` lines are anchored to the top folder, and the build skill is always tracked. `--update` repairs an
  existing project's `.gitignore` and commits the files it had missed.
- A test fails if any file of the kit is ignored by git, so this cannot happen again.

## 2.7.0 (2026-12-20)

Every project starts like a studio engagement: the team understands the owner, researches, proposes once, and then
runs on its own.

- **The interview.** `/ask interview me` asks the owner one question at a time (the idea, users, success, must and
  must not, constraints, taste, what they decide) and writes `product/brief.md` in their words, with the vision,
  users and non-goals. "I don't know" becomes an open question for the research.
- **The kickoff.** `./kit kickoff` tracks research, directions, architecture, the team and the proposal. The
  agenda gives each loop its next phase. The lead staffs the discovery with specialists, and `/research kickoff`
  and `/design kickoff` say what each phase leaves.
- **One sign-off.** The proposal is a `kickoff` review pack: directions as options, the team's pick, the
  architecture, the team and how it works, and milestone 1 with its cost. It replaces the separate "How we will
  work" request. Nothing reaches building before it is signed off, and the portal shows the kickoff while it runs.
- **The team knows the product better than the owner.** The vault gets `user` and `rival` notes. The research
  phase is not done until the vault holds at least 2 user, 3 rival, 1 domain and 5 source notes, and `/ask`
  answers the owner's product questions from it.
- From `--update`: the new commands, skills and note templates. Existing projects have no `product/brief.md`, so
  they are not held at a kickoff; a project that wants one copies `product/brief.md` from the kit and runs
  `/ask interview me`.

## 2.6.1 (2026-12-20)

- Documentation: a new README, and guides in `docs/` (getting started, working with your team, how it works,
  existing projects, configuration, troubleshooting) replace `SHIPKIT.md`. `CONTRIBUTING.md` and an MIT `LICENSE`.
- `./kit help` lists `kit portal` on its own line (it had split the `outbox add` usage).
- The kit's own check is green again: the bet's parts moved to `lib/parts.mjs`, and the owner tests to their own file.

## 2.6.0 (2026-12-19)

**Cheaper, attributable spend; skills without merges; the owner is told.**
- **Models per role.** `team/config.json` "models" (default lead sonnet, make opus, play sonnet, player opus,
  specialist opus); `./kit models` prints them, the lead starts each session and subagent on its model, and
  `./kit judge start` names the player's.
- **Wind down before the budget.** Past `budget.windDownPct` (0.8) of the day, every loop finishes only what is in
  hand and starts nothing new, so the hard stop no longer cuts work in half.
- **Rounds resume, and score one build.** A play round cut off on the same build resumes from its saved notes
  (`./kit judge start` says so; `--fresh` forces a new one). A round whose build changed under it is refused.
- **Spend has an owner.** Open sessions' spend is tagged with the session's role, and make's and play's with the
  bet in progress and its stage: `./kit cost --by role|bet|stage` now mean something.
- **No more skill merges.** The kit's skills are the kit's and are always replaced on update. Each reads the team's
  own rules first from `team/skills/<name>.md`, where `/improve` now writes. A skill the team had edited in place is
  kept once as `team/skills/<name>.before-kit.md`, with one inbox item to distill it; older merge items close.
- **The owner is told.** A new review pack or delivery shows a desktop notification (macOS) and the lead sends it to
  the owner's phone; the portal rebuilds on every loop log and outbox change. `./kit portal notify` on demand.

## 2.5.0 (2026-12-19)

**The agency workflow: review packs, the owner's few big decisions, the team's own proposals, a portal.**
- **Review packs.** A decision reaches the owner as `team/packs/NAME.md` with the ask, problem, evidence (linked),
  two or three options side by side, the team's pick and the cost; `./kit outbox add ... --pack` refuses one that
  misses a part. New outbox kinds: `discovery` (is a large idea worth exploring?), `concepts` (which direction?) and
  `opportunities` (which of the team's own ideas to explore), each needing a pack.
- **Gates.** A large bet (`--size L`) needs the owner's "worth exploring" before design; a large bet or one with new
  screens needs their pick of a direction, which replaces the separate screen preview. A "no" drops it cheaply.
- **Evidence.** `./kit bet score` needs `--evidence opinion|repeated|observed|measured|proven`, which caps the
  confidence it may claim (an opinion, the owner's included, at 0.3). The card shows it.
- **The team proposes.** Every `opportunitiesDays` (7) the agenda asks for an opportunities pack: at most three ideas
  that fit the vision, each with evidence; ideas the owner passed on come back only with new evidence.
- **After launch.** A bet graded as a miss asks the owner keep, change or drop, with the team's pick; hits ask nothing.
- **The portal.** `./kit portal` writes `.kit/state/portal/`: what waits for the owner (each pack as a page, images
  inlined), the loops, every ticket with its stage, evidence and latest scores, recent decisions, and results.
- **The team installs its own skill merges.** `./kit skill adopt NAME --from FILE` and `./kit agent adopt` put a
  merged skill or specialist in place (Claude Code guards `.claude/` against direct edits). A kit update now folds an
  older open merge item into one, and `/lead` does the merge itself; the owner is never asked.

## 2.4.0 (2026-12-19)

**The lead designs how each project is run; the owner reviews it once.**
- Once the vision exists, the agenda asks the lead for `team/operating-model.md` (template in
  `.kit/templates/operating-model.md`): the team and its specialists, the sessions, the workflow and its stages,
  what the owner is asked, and where the team's own proposals come from. The lead files it to the owner as one
  `direction` request ("work this way" recommended) and works by it meanwhile; it adapts it later on its own.
- `./kit agent new NAME --description "Use when ..." [--tools A,B]` creates a project specialist in
  `.claude/agents/` from a template; `./kit agent` lists them. Cap: `caps.agents` (12).
- `/lead` and `/cycle` work by the operating model; the maker brings specialists in for their stage. The owner
  makes requests and big decisions and is never asked to manage the work.

## 2.3.0 (2026-12-19)

**Four roles: leader, maker, checker, and `/ask` for the owner.**
- `/ask` is now the owner's communicator and assistant, not only a reader: it researches on the web (real products,
  users' own words, numbers, every claim linked) and brainstorms with the owner (wide options first, then narrowed
  with them), keeping evidence, the loop's view and its own opinion apart. On the owner's yes it keeps the result
  as a sourced note in `product/notes/` and sends the idea to the team. It carries the owner's steering to the
  maker or the checker (`./kit inbox add ... --for make|play`). It still never writes code, designs, bets or scores.
- The constitution names the team's roles: the leader (`/lead`), the maker (`/cycle`), the checker (`/play`).

## 2.2.4 (2026-12-19)

- **`--update` delivers skill changes.** It used to leave every skill that differed from the new kit untouched, so a
  project kept the skills it was born with: the first driven project still ran the 2.1.0 `/lead`, which knew only
  subagents. Now a skill the team never edited (clean, last committed by shipkit) is replaced; a skill the team
  edited is kept, the kit's new version is put in `.kit/state/kit-files/`, and an inbox item asks the loop to merge it.

## 2.2.3 (2026-12-19)

- `/lead`: on a tick a timer started, the app may refuse to start a session; the lead then proposes it as a card
  the owner clicks, and says so in its `loop:` line.

## 2.2.2 (2026-12-19)

- `/lead` now actually starts the make and play sessions in the Claude app: the skill names the tool
  (`mcp__ccd_session__start_session`, loaded through ToolSearch), asks the owner the first time with a "New session /
  Do it here" card per loop, keeps the sessions in this team folder (no worktree), and restarts an approved loop
  without asking. Before, it said "use the tool you have", found none loaded, and quietly ran both loops as its
  own subagents.

## 2.2.1 (2026-12-19)

- A spent daily budget pauses the lead instead of ending it: it tells the owner what unblocks it and waits;
  `./kit wait` now also wakes on a change to `team/config.json`, so raising `budget.perDayUsd` resumes the team at
  once (and a new day resumes it at midnight). Before, the owner had to start `/loop /lead` again.

## 2.2.0 (2026-12-19)

**Every product defines how it is judged, and a separate session plays it as its hardest user.**
- **`product/quality.md`**, per product: the hardest user (who uses it hardest and forgives least), the method the
  player follows every round (devices, real data volumes, first run and return, the abuse), and 4 to 8 dimensions,
  each with what 10 looks like and how to test it. A game, a finance app and a document are judged differently.
  `/design` writes it on the first bet users will see; the gate refuses `--ui new|change` until it is real (not the
  template); the agenda asks for it on a bet already in progress. `./kit floor` flags a dropped dimension: the gate
  is sharpened, never softened, except by the owner. The player's scores and its brief come from this file.
- **`/lead` starts two sessions**, make (`/loop /cycle`, implements) and play (`/loop /play`, quality control), and
  decides for each whether it uses subagents (play defaults to a fresh subagent per round). It reads
  `./kit loop status`, steers with `./kit inbox add ... --for make|play`, restarts a loop that went quiet, and
  falls back to subagents where it cannot start sessions.
- **The player cannot see how it was built.** `./kit role play` makes the guard close `repos/`, `team/design/`,
  `team/research/` and git to that session and its subagents; it writes only evidence under `team/judge/`.
- `./kit agenda --loop make|play` gives each loop its own rows; `./kit loop log --loop make|play|lead`;
  `./kit wait` also wakes on another loop's tick.
- After `--update`: stop the old loop and start `/loop /lead` in a new session.

## 2.1.0 (2026-12-19)

**One lead loop, two sub-loops: make and play.** From the first driven project: the owner found the output "at
like 80%" and wanted a loop that plays and feeds quality back until it is human-level.
- **`/loop /lead`** is now how the owner runs the team. Each tick the lead runs **make** (one `/cycle`, as a fresh
  subagent) and **play** (a fresh player that plays the latest build), reads both, steers the next tick, and paces
  itself (60 seconds with work, `./kit wait` when only the owner can unblock it). `/loop /cycle` still works alone.
- **The play loop scores, not just passes.** A product verdict now scores six dimensions from 1 to 10 (task, feel,
  look, clarity, delight, robustness), with anchors: 10 is as good as the best reference, 8 a good release, 6 a
  prototype. `team/config.json` "quality.bar" (default 8, the owner's) is the bar: the kit refuses a pass with any
  score below it. The player's notes, worst first, become the next make tick's work.
- `./kit judge rounds B-...` shows the scores per round. Three rounds without the weakest score rising is **stuck**:
  the agenda says to change the approach (engine, art, design) or ask the owner, instead of polishing again.
- `/design` copies the picked direction, key images and references into `product/taste/`, so the player compares
  the build against what the owner chose.
- After `--update`: start the team with `/loop /lead` in a new session.

## 2.0.8 (2026-12-19)

- **The loop wakes when the owner answers.** A loop waiting only on the owner slept 30 to 60 minutes, so an answer
  given in `/ask` sat unread. `./kit wait` blocks until the inbox or outbox changes; `/cycle` runs it in the
  background when only the owner can unblock it, so the next cycle starts seconds after the owner writes (a 30
  minute wake stays as the fallback).

## 2.0.7 (2026-12-19)

- **Paid tools are granted by the owner.** `team/config.json` "tools": `{ NAME: { "env": ["KEY"], "capUsd": N } }`
  gives a team tool those keys from `.env`, and no others, plus a spend cap the kit holds. Every `./kit cost log`
  the tool makes counts against the cap, and `./kit tool NAME` refuses to start it once the cap is spent
  (`KIT_TOOL_LEFT_USD` tells the tool what is left). **A tool without a grant gets no keys.** After `--update`, add
  a grant for each paid tool you already allowed. `./kit tool` lists each tool's grant and spend, key names only.
- **Open sessions count against the budget.** `/loop /cycle` and `/ask` in an open session reported no cost, so
  `./kit cost` said $0 and the daily budget never stopped the loop. The kit now reads those sessions' Claude Code
  transcripts (subagents included), prices them from `team/config.json` "prices" (USD per million tokens, defaults
  for the current models), and logs the growth before `agenda`, `brief`, `cost` and `run`. Headless `./kit run`
  sessions are still counted from their own reports, never twice.
- App ports moved to 5100-5899, clear of the swarm's worker ports (4100 and up).

## 2.0.6 (2026-12-19)

- `/loop /cycle` keeps going when the owner talks in its session: every turn, a reply to the owner too, schedules
  the next wake (a turn without one ended the loop). With work left the next cycle starts in 60 seconds, not 2
  minutes, and every reply ends with `loop: next cycle in N min (why)` or `loop: stopped (why)`, so a pause between
  cycles no longer looks like a stop.

## 2.0.5 (2026-12-19)

- `/design` starts a product's first UI with taste: references, two or three directions that differ in art, motion,
  sound and stack, each with a key image, filed as one `direction` request so the owner picks the feel. Minimal is
  a direction, never a default; a game is built on a game engine. When the experience is the product, the preview
  is a playable `prototype` repo, not static screens. (From the first driven project: the owner found a DOM/SVG
  pipe game with system fonts "lacking taste".)

## 2.0.4 (2026-12-19)

- The guard reads a `./kit` command's quoted text (a loop note, a commit message, the owner's quote) as data: a
  note that mentions `team/ledger/` or `.env` is no longer refused. The shell around `./kit` is still checked.
- Each project's app gets its own port (4100-4899, fixed per team folder and repo) instead of the shared 4000, so
  two projects on one machine do not collide. The kit starts an app with `$PORT` set from its rules' url. Existing
  projects keep their url.

## 2.0.3 (2026-12-19)

- The guard hook sees every tool call (matcher `*`) and decides in its own code, so a new kit protection applies on
  the next call. Only a change to `.claude/settings.json` itself needs a new session; this is the last one that does.

## 2.0.2 (2026-12-19)

- **The owner's keys, used and never seen.** Put API keys in the team folder's `.env` (gitignored). No agent may read
  or write it (deny rules, and the guard now also checks reads and refuses shell commands that touch `.env`);
  `./kit tool NAME` passes its values to the project's own tools. A paid API is used through a tool, never by
  pasting a key into a prompt. Start a new session after `--update` so the new rules load.
- `--update` commits what it changed in the team folder ("kit A → B"), so the loop does not stop on it.

## 2.0.1 (2026-12-19)

From the first driven project (a pipe puzzle game):
- `./kit bet new --from I-...` closes that inbox item ("became B-..."), so the agenda lists the work once, not twice.
- `./kit commit` commits the kit's record in the team folder too (bets, inbox, outbox, ledger, judge evidence): the
  team's history is in git instead of untracked files. It still never counts as uncommitted work at a gate.

## 2.0.0 (2026-12-19)

A project is now a team folder plus its repos. `--update` brings the kit; a 1.x project moves its code first
(`--update` refuses and prints the three steps).

- **The team folder and `repos/`.** The folder holds `CLAUDE.md`, `./kit`, `product/` and `team/`; everything the
  team makes lives in `repos/`, one git repository each, with a kind: `code`, `prototype`, `design` or `doc`.
  `team/repos.json` registers them (written by `./kit` only) and `team/rules/<repo>.json` holds each one's layers,
  caps, exemplars, commands and how to start it. `./kit repo new NAME --kind K` makes one from the kind's template;
  `./kit repo link NAME PATH` (the owner only) links one that lives elsewhere without changing anything inside it.
- **Every gate per repo.** `./kit check [--repo R]` checks the team folder (links, vault, tools) and each repo with
  its own rules, running its commands in the repo; `./kit commit -m` commits each repo after its own check, then the
  team folder; a bet records the base of the team folder and of every repo, and `./kit floor B-...` and the new
  `./kit diff B-...` read them all (a repo made since is read from empty); the judge starts every repo with an
  "app" and the replay smoke-tests each; `./kit swarm` parts each live in one repo, with worktrees in `repos/.work/`.
- **Anchored guardrails.** Deny and ask rules start with `/`, so they match the team folder only: `Edit(/.kit/**)`
  protects the running kit and no longer blocks a repo that develops a kit. `--update` replaces the old
  unanchored rules. The kit's tool limits for the loop, the reviewer and the judge always apply; `team/config.json`
  only adds to them. The judge may not read `repos/`.
- **Adopt links, never moves.** `--adopt <repo>` makes `<repo>-team` beside it with the repo linked; `--link
  PATH[:kind]` does the same at init, for several repos. `/learn <repo>` maps a linked repo before the first bet.
- **Prototypes open in a browser.** `./kit serve DIR PORT` serves a folder; a prototype repo starts with it.
- **Fixed.** `./kit commit -m MSG` parses `-m` (only `--m` worked); the constitution's protected block is whole
  again (the friction line and a stray marker fragment were cut by an earlier edit).

## 1.0.0 (2026-12-19)

The first full kit: an autonomous software team in a folder.

- **Loop.** `./kit agenda` picks the work; `/loop /cycle` in Claude or `./kit run --cycles N` headless; stops by
  itself when quiet, out of budget, or when an owner file has an uncommitted edit.
- **Stages and gates.** idea → researched → designed → building → reviewed → judged → delivered → graded, each gate
  enforced by `./kit bet advance`; sizes S/M/L; a done-when command per bet; three reworks stop a bet as stuck.
- **Quality, kept by others.** `kit check` (layers, purity, size, references, the starter example, the stack's
  commands), `kit floor` (nothing skipped, deleted, silenced, left as a placeholder or loosened), a blind code
  reviewer, and a product judge that uses the app in a browser and must save evidence. Verdicts bind to the code
  they saw.
- **The owner.** Asked only five kinds of thing (release, preview, direction, spend, external); every decision is
  theirs, behind Claude's permission prompt or a TTY.
- **Knowledge and learning.** A typed vault with templates, links and an index; a lessons queue capped at 20 that a
  lesson leaves only with the commit that changed its step; weekly and monthly passes.
- **Guards.** A PreToolUse hook that audits every edit and command and refuses writes into the kit's state; one
  commit door (`./kit commit`) that runs the checks and refuses secrets.
- **Team.** `./kit swarm` runs a large bet as parts in waves, in worktrees, with ports, databases and locks;
  parallel work is earned by three accepted deliveries in a row.
- **A clean folder.** A project shows `CLAUDE.md`, `kit`, `app/`, `product/` and `team/`; the kit lives in `.kit/`.
- **The owner must be happy, not the tests.** The judge first does the user's real task from the vision with no
  hints, then the examples, then tries to break it; its play-through becomes a browser script, and every journey
  the owner accepts is replayed with `./kit replay` in every check, with a clean-load smoke test for any app.
- **Packs.** node and python, zero dependencies. `--adopt` moves the kit into an existing repo; `--update` brings
  fixes, merges settings and tool lists, removes retired kit files.
