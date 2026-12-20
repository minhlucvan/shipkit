// The owner's chat, for tests: a Claude Code transcript the kit reads to check that a decision is the owner's words.
import fs from 'node:fs';
import path from 'node:path';

/** Point the kit at a fresh transcript folder inside the test's project. */
export function chats(tmp) {
  process.env.KIT_TRANSCRIPTS = path.join(tmp, '.transcripts');
  fs.mkdirSync(process.env.KIT_TRANSCRIPTS, { recursive: true });
}

/** The owner types this in /ask, in the session `session` (its transcript is <session>.jsonl). */
export function said(text, { session = 'owner' } = {}) {
  const line = { type: 'user', timestamp: new Date().toISOString(), message: { role: 'user', content: `<command-name>/ask</command-name>\n<command-args>${text}</command-args>` } };
  fs.appendFileSync(path.join(process.env.KIT_TRANSCRIPTS, `${session}.jsonl`), `${JSON.stringify(line)}\n`);
}
