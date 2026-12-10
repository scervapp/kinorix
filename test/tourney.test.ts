import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedByLevel } from '../src/server/tournament.js';

test('tournament seeding pairs Kinos of similar level and gives byes to the highest', () => {
  const lv = [20, 50, 22, 48, 31, 29];
  const pairs = seedByLevel(lv, 8);
  assert.equal(pairs.length, 4);
  assert.deepEqual(pairs.slice(0, 2).map(p => [lv[p[0]!], p[1]]), [[50, null], [48, null]], 'two byes to the top levels');
  const real = pairs.slice(2).map(([a, b]) => [lv[a!], lv[b!]].sort((x, y) => x - y));
  assert.deepEqual(real, [[29, 31], [20, 22]]);
  const all = pairs.flat().filter(x => x !== null).sort();
  assert.deepEqual(all, [0, 1, 2, 3, 4, 5], 'every entry is placed once');
  assert.equal(seedByLevel([25, 25], 2).flat().filter(x => x !== null).length, 2);
});

import { Game, freshState } from '../src/game/engine.js';
test('underdog protection: a protected tournament loss knocks out, never kills', () => {
  const T0 = Date.UTC(2026, 11, 8, 15), S = freshState(T0);
  new Game(S, { now: T0, testTools: true }).act('hatch', { sp: 'ember', name: 'Low' });
  const g = new Game(S, { now: T0 }); g.startFight(S.pet, 'ranked', { keeper: undefined as any });
  Object.assign(S.battle, { kind: 'tourney', blood: true, protected: true, underdog: true });
  g.fightEnd(S.pet, false, S.battle);
  assert.equal(S.pet.status, 'alive'); assert.ok(S.pet.koUntil > T0); assert.match(S.battle.result, /underdog protection/);
});
