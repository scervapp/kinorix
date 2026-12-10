import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gainStat, budget, total, statMult, blockSoak, headStart, genStats } from '../src/game/stats.js';
import { makeFighter, resolveTurn } from '../src/game/fight.js';
import { Game, freshState } from '../src/game/engine.js';

test('stat budget: 3 points per level, gains stop when full', () => {
  const p: any = { lvl: 2 };
  assert.equal(budget(p), 6);
  for (let i = 0; i < 10; i++) gainStat(p, 'off', 1);
  assert.equal(total(p), 6); assert.equal(p.st.off, 6);
  assert.equal(gainStat(p, 'def', 1), 0, 'no room left');
  p.lvl = 3; assert.equal(gainStat(p, 'def', 1), 1, 'leveling up opens room');
  const h: any = { lvl: 1, stHead: 5 }; assert.equal(budget(h), 8, 'bloodline head start sits on top of the budget');
});

test('damage scales by Offense against Defense, clamped; blocks soak more with Defense', () => {
  assert.equal(statMult(50, 50), 1); assert.equal(statMult(200, 0), 1.5); assert.equal(statMult(0, 200), 0.5);
  assert.equal(blockSoak(50, 50), 0.5); assert.equal(blockSoak(0, 100), 0.8); assert.equal(blockSoak(100, 0), 0.5);
  const sure = () => 0.5;
  const mk = (st: any) => makeFighter({ name: 'x', sp: 'air', lvl: 20, power: 10, trust: 60, bold: 50, health: 100, stage: 1, branch: 'gentle', st });
  const hitFor = (aSt: any, dSt: any, dMove: any = 'quick') => { const A = mk(aSt), D = mk(dSt); A.en = D.en = 10; const hp = D.hp; resolveTurn(A, D, 'heavy', dMove, sure); return hp - D.hp; };
  const even = hitFor({ off: 30 }, { def: 30 }), strong = hitFor({ off: 60 }, { def: 0 }), weak = hitFor({ off: 0 }, { def: 60 });
  assert.ok(strong > even && even > weak, `${strong} > ${even} > ${weak}`);
  const g1 = hitFor({ off: 30 }, { def: 30 }, 'guard'), g2 = hitFor({ off: 0 }, { def: 60 }, 'guard');
  assert.ok(g2 < g1 && g2 >= 1, 'a high-Defense guard soaks more but never everything');
});

test('stats grow by doing: drills, play, fights; bloodline head start', () => {
  const T0 = Date.UTC(2026, 11, 8, 15), S = freshState(T0);
  const g = (k: string, a: any = {}) => new Game(S, { now: T0, testTools: true }).act(k, a);
  g('hatch', { sp: 'ember', name: 'Sparky' }); S.pet.energy = 100;
  g('train', { drill: 'def' }); assert.equal(S.pet.st.def, 1);
  g('train', { drill: 'agi' }); assert.equal(S.pet.st.agi, 1);
  g('play'); assert.ok(S.pet.st.foc > 0, 'play builds focus');
  const G = new Game(S, { now: T0 }); S.pet.energy = 100; G.startFight(S.pet, 'spar');
  S.battle.me.nHit = 4; G.fightEnd(S.pet, true, S.battle);
  assert.ok(S.pet.st.off >= 0 && total(S.pet) <= budget(S.pet));
  assert.deepEqual(headStart({ st: { off: 80 } }, { st: { def: 40 } }), { k: 'off', n: 8 });
  assert.equal(headStart({ st: { off: 5 } }, null), null, 'tiny stats pass nothing on');
  const st = genStats(20); const t = st.off + st.def + st.agi + st.foc; assert.ok(t >= 36 && t <= 48);
});
