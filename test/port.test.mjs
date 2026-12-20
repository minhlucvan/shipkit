// The app port a test project gets: never one the OS hands out as ephemeral, never the same twice (I-20261220-88).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appPort } from './port.mjs';

test('two app ports picked in one process never collide, and each is below every ephemeral range (I-88)', async () => {
  const a = await appPort();
  const b = await appPort();
  assert.notEqual(a, b, 'a second pick is another port');
  // macOS hands out 49152-65535 and Linux 32768-60999: below 32768, another process's browser or client never gets it
  for (const p of [a, b]) assert.ok(p >= 1024 && p < 32768, `${p} is below 32768`);
});
