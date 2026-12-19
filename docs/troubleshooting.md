# Troubleshooting

Start with `/ask brief me` or the portal. Most of what looks like a stall is the team waiting on a budget or on you.
These are the cases that come up most.

**The loops stopped and say "budget".**
The day's budget is spent. The team resumes on its own the next day. To continue now, raise `budget.perDayUsd` in
`team/config.json` and commit. The lead notices within a minute.

**"An uncommitted edit" to an owner file, and the team will not start.**
You (or an update) changed `product/vision.md`, `team/config.json` or another of your files without committing.
Commit or revert it: `git commit -am "owner: …"`. The team never builds on a change you have not settled.

**The lead never offered to start the make and play sessions.**
Starting sessions works in the desktop app's Code tab. In a terminal the lead runs them as subagents instead and
says so. If you are in the app, check that the project is on the current kit (`./kit help` mentions `kit role`).
Then press Esc and run `/loop /lead` again in a new session.

**A loop shows "never" or went quiet in the portal.**
The lead restarts a loop that has been quiet for 20 minutes while it has work. If the app refused to start a
session from a timer, you see a card to click instead. `./kit loop status` shows each loop's last tick.

**Something waits for me that I did not expect.**
Every request comes with options and a recommendation. Answering with the recommendation is always safe. A request
that no longer applies (the team moved past it) can be withdrawn by the team. Ask
`/ask is the level select request still needed?`.

**The checker's scores look too kind or too harsh.**
Tell it: `/ask tell the checker to be harsher on load time on old phones`. The method itself lives in
`product/quality.md`, which you can sharpen. A dimension can be added, never dropped.

**The same problem keeps coming back.**
Reject the delivery with what you saw. Your words become an acceptance example replayed on every check. If the
team corrects the same mistake twice, `/improve` turns it into a check.

**Claude Code asks me to approve edits under `.claude/`.**
The team installs its own skills and specialists through `./kit skill adopt` and `./kit agent adopt`, which do not
need your approval. A prompt usually means an agent tried to edit the file directly. Denying it is safe.

**A command is refused with "this command touches .env".**
That is the guard working: agents never read your keys. Paid services go through a granted tool. See
[configuration](configuration.md#paid-tools-and-keys).

**The kit itself is broken.**
Run `npm test` in your shipkit checkout, then `./kit check` in the team folder. Please
[open an issue](https://github.com/minhlucvan/shipkit/issues) with both outputs and your kit version
(`cat .kit/VERSION`).
