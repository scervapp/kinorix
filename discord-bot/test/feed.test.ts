import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekSchedule, etParts } from '../src/schedule.js';
import { due, boardsText } from '../src/feed.js';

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

test('weekly leaderboard post lists the top Kinos and skips empty boards', () => {
  assert.equal(boardsText({ champions: [], ladder: [{ label: 'Lv 20-29', list: [] }], fastest: [], bloodlines: [] }, 'https://x'), '');
  const t = boardsText({
    champions: [{ name: 'Cinder', keeper: 'Moe', lvl: 50, titles: 1, slays: 2, defenses: 0 }],
    ladder: [{ label: 'Lv 20-29', list: [{ name: 'Vex', keeper: 'Kessa', lvl: 27, rw: 7, rl: 1 }] }, { label: 'Lv 50', list: [] }],
    fastest: [], bloodlines: [{ line: 'Vex', keeper: 'Kessa', titles: 0, w: 12, slays: 0, gen: 2 }],
  }, 'https://x');
  assert.match(t, /🥇 \*\*Cinder\*\* \(Moe, Lv50\): 1 title, 2 slain/);
  assert.match(t, /Ranked, Lv 20-29/); assert.doesNotMatch(t, /Lv 50__/); assert.doesNotMatch(t, /Fastest/);
  assert.match(t, /Vex line/);
});
