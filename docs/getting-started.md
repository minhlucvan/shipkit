# Getting started

This guide takes you from nothing to your first delivered feature. Plan for ten minutes of your time, then the team
works on its own while you check in now and then.

## 1. Install

You need [Node.js](https://nodejs.org) 20 or newer, git, and [Claude Code](https://claude.com/claude-code). The
desktop app's **Code** tab is the best place to run a team: there the loops run as separate sessions you can watch.

```bash
git clone https://github.com/minhlucvan/shipkit
cd shipkit
npm test          # optional: the kit's own tests, about a minute
```

There is nothing else to install. The kit has no dependencies, and neither do the projects it creates until the
team decides they need some.

## 2. Create a project

```bash
node shipkit.mjs ../pipes --name pipes --pack node
```

- `../pipes` is the **team folder**, the place you open in Claude Code.
- `--pack node` gives the team a Node starting point (`python` is the other pack). Leave it out and the team picks
  a stack during its first design.
- Already have code? See [existing projects](existing-projects.md).

The folder looks like this:

```
pipes/
  CLAUDE.md     the team's constitution: roles, rules, who decides what
  kit           the team's command line (./kit help lists everything)
  product/      yours: the vision, the users, what it must never become
  team/         the team's working files: tickets, research, designs, play notes, ledgers
  repos/app/    what the team builds, in its own git repository
```

You will mostly read `product/` and the portal. Everything in `team/` is the team's.

## 3. The interview

Open the folder in Claude Code and talk to `/ask`, your assistant:

```
/ask kickoff
```

Like a studio's first meeting with a client, it asks one question at a time for about fifteen minutes: the idea,
who it is for, what they do today, what success looks like, what it must and must not do, your budget, deadline and
devices, three products you love and one you dislike, and what you want to decide yourself. "I don't know" is a fine
answer: it becomes a question for the team's research. You bring the idea and the vision. The team finds the rest.

`/ask` plays it back as `product/brief.md` in your words, and saves it with `vision.md`, `users.md` and
`non-goals.md` when you say yes. Claude Code also asks your permission before it writes. Already know exactly what
you want? Say it in one go (`/ask kickoff: here is my idea…`) and it only asks what is missing.

Not sure what you want yet? Ask for help first:

```
/ask research the best pipe puzzle games on mobile: what players love and hate in reviews
/ask brainstorm with me: how could levels 6 to 10 stay interesting without a harder timer?
```

## 4. Set a budget

Open `team/config.json` and set what the team may spend per day:

```json
"budget": { "perDayUsd": 20 }
```

At 80% of it the team finishes what it is doing and starts nothing new. At 100% it pauses until the next day or
until you raise the budget. Commit the change (`git commit -am "owner: budget"`): the team will not work over an
uncommitted edit to your files. See [configuration](configuration.md) for models and paid tools.

## 5. Start the team

Open a **second** session in the same folder (keep the first one: it is your chat with the team) and start the
team there. It keeps running on its own, so leave it open:

```
/loop /lead
```

What happens next:

1. **The kickoff.** The lead staffs a discovery (an analyst, an architect, a designer if people will look at it)
   and starts the **make** and **play** sessions. In the desktop app you see a card for each: click **New
   session**. In a terminal it runs them as subagents instead. Make researches your users, rivals and domain into
   the team's knowledge base, then drafts two or three directions (with images or a prototype) and an
   architecture. The lead designs the team and how it will work on *this* product.
2. **One proposal.** You get the *Kickoff* review pack: the directions side by side, the team's pick, how it will
   be built, the team and its way of working, and **milestone 1**: what you will get, when, and what it costs.
   Answer in your own words: `/ask go with A`, or `/ask change: …`. Nothing is built before you sign it off. (`./kit kickoff` shows
   where the kickoff is.)
3. **The team runs on its own.** Milestone 1 becomes tickets. For anything large or with new screens, you may get a
   *"Which direction?"* pack later. Nothing else needs you.
4. **Make builds; play plays.** Every new build is played as the hardest user and scored. Make fixes the worst
   findings first. This repeats until every score reaches your bar. You see none of it unless you look.
5. **You get a delivery**: *"Ready to try"*, with how to open it and the checker's evidence.

Leave the sessions running. You can close the window you typed in. The lead wakes the other loops when there is
news and restarts one that goes quiet.

## 6. Check in

```
/ask brief me
```

This gives you what is ready to try, what waits for you, and what the team spent. For everything on one page:

```bash
./kit portal && open .kit/state/portal/index.html
```

When a review pack or a delivery is filed, you get a desktop notification on macOS. The lead also sends it to your
phone if Claude's notifications are on.

## 7. Answer and give feedback

Answer in your own words, in `/ask`. No request numbers to type: `/ask` knows which request you mean, and asks
by name only if two could fit.

```
/ask go with A
/ask B, but with A's colours
/ask no: on my phone the tiles are too small to tap, and level 3 felt impossible
```

A "no" is the most useful answer you can give. Your words become a test the product must pass from then on, and the
work goes back to the team.

## 8. Stop, pause, resume

- **Pause for the day:** do nothing. The budget pauses the team, and it resumes the next day.
- **Stop:** press Esc in the lead session and close the make and play sessions. Nothing is lost: every tick is
  logged, and `/loop /lead` picks up where it left off.
- **Without a window open:** `./kit run --cycles 8` runs the same work headless, for example from cron. Each cycle's
  cost goes in the ledger.

## Next

- [Working with your team](working-with-the-team.md): everything you can ask and tell it.
- [How it works](how-it-works.md): what the team does between your check-ins, and why you can trust it.
