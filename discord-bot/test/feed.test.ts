import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekSchedule, etParts } from '../src/schedule.js';
import { due } from '../src/feed.js';

test('sign-ups close Saturday noon US Eastern, across daylight saving', () => {
  for (const day of ['2026-12-09T15:00:00Z', '2026-07-08T15:00:00Z']) {
    const w = weekSchedule(Date.parse(day)), p = etParts(w.close);
    assert.equal(p.dow, 6); assert.equal(p.h, 12); assert.equal(p.mi, 0);
    assert.equal(etParts(w.title).dow, 0); assert.equal(etParts(w.title).h, 20);
  }
});

test('clock reminders fire in their window only, once per week key', async () => {
  const w = weekSchedule(Date.parse('2026-12-09T15:00:00Z'));
  assert.deepEqual((await due(w.lastCall + 60000, 'https://x')).map(p => p.key), [`${w.week}:lastcall`]);
  assert.equal((await due(w.lastCall + 30 * 60000, 'https://x')).length, 0); // too late: skipped
  assert.equal((await due(w.friday - 60000, 'https://x')).length, 0);
});
