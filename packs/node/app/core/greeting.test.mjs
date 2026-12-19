// Exemplar: a test. Written first, against the contract; one behaviour per test, named as the behaviour.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGreetingRequest } from '../contracts/greeting.mjs';
import { greet } from './greeting.mjs';

test('greets by the part of the day', () => {
  assert.equal(greet({ name: 'An', at: '2026-01-01T08:00:00Z' }).text, 'Good morning, An.');
  assert.equal(greet({ name: 'An', at: '2026-01-01T20:00:00Z' }).text, 'Good evening, An.');
});

test('a request without a name is refused with the reason', () => {
  assert.deepEqual(parseGreetingRequest({ name: ' ' }), { ok: false, error: 'name is required' });
});
