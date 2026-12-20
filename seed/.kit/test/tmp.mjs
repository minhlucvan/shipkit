// Temp folders for tests (I-20261220-76): each one a test file makes is removed when that file's tests end, passed
// or failed, so the suite never fills the disk. Every test file makes its folders here, never with mkdtemp itself.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';

const made = [];

after(() => {
  for (const d of made.splice(0)) fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 });
});

/** A new empty folder under the system temp folder, named PREFIX plus random letters. */
export function tempDir(prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(d);
  return d;
}
