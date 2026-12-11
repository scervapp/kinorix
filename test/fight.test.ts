import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFighter, resolveTurn, blocked, obeyChance, aiPick, beats, BEATS, tellFor, comboOf, type Move } from '../src/game/fight.js';

const mk = (sp: string, o: any = {}) => makeFighter({ name: sp, sp, lvl: 10, power: 5, trust: 100, bold: 50, health: 100, stage: 0, ...o });
const sure = () => 0.5; // obedient (trust 100), no crits, mid damage roll

test('guard blocks a quick strike and gains energy', () => {
  const A = mk('ember'), B = mk('ember');
  const out = resolveTurn(A, B, 'quick', 'guard', sure);
  assert.equal(B.hp, B.max);
  assert.equal(out.b, 'guard');
  assert.equal(B.en, 4 + 1 + 2);
});
test('dodge avoids a heavy blow; quick catches a dodge', () => {
  let A = mk('moss'), B = mk('moss');
  resolveTurn(A, B, 'heavy', 'dodge', sure); assert.equal(B.hp, B.max);
  assert.equal(blocked(B, 'dodge'), 'Not twice in a row');
  A = mk('moss'); B = mk('moss');
  resolveTurn(A, B, 'quick', 'dodge', sure); assert.ok(B.hp < B.max);
});
test('feint breaks a guard and staggers', () => {
  const A = mk('pud'), B = mk('pud');
  resolveTurn(A, B, 'feint', 'guard', sure);
  assert.ok(B.hp < B.max); assert.ok(B.stagger);
  assert.equal(blocked(B, 'heavy') === '' || B.en >= 4, true);
});
test('energy gates heavy blows; elder powers need an elder', () => {
  const A = mk('air'); A.en = 2;
  assert.equal(blocked(A, 'heavy'), 'Not enough energy');
  assert.ok(blocked(A, 'elder'));
  const E = mk('air', { stage: 2, lvl: 30, branch: 'fierce' }); E.en = 6;
  assert.equal(blocked(E, 'elder'), '');
});
test('low trust makes a Kino disobey more often', () => {
  assert.ok(obeyChance(mk('ember', { trust: 100 })) > 0.95);
  assert.ok(obeyChance(mk('ember', { trust: 0 })) < 0.7);
});

test('winning turns charges the finisher, which then ignores dodge', () => {
  assert.equal(mk('ember').focus, 1, 'a deep bond starts one charge in');
  assert.equal(mk('ember', { trust: 90, resent: 4 }).focus, 0, 'resentment cancels the head start');
  const A = mk('ember', { trust: 60 }), B = mk('ember');
  assert.match(blocked(A, 'finish'), /Win 3 more/);
  const out = resolveTurn(A, B, 'guard', 'quick', sure);
  assert.equal(A.focus, 1);
  assert.ok(out.fx.some(e => e.on === 'A' && e.k === 'block'));
  A.focus = 3; A.en = 10;
  assert.equal(blocked(A, 'finish'), '');
  const hp = B.hp, o2 = resolveTurn(A, B, 'finish', 'dodge', sure);
  assert.ok(B.hp < hp);
  assert.equal(A.focus, 0);
  assert.ok(o2.fx.some(e => e.on === 'B' && e.k === 'hit'));
});

test('casual damage multiplier scales hits', () => {
  const A = mk('ember'), B = mk('ember'), C = mk('ember'), D = mk('ember');
  C.dm = 1.35;
  resolveTurn(A, B, 'heavy', 'guard', sure); resolveTurn(C, D, 'heavy', 'guard', sure);
  assert.ok(B.max - B.hp < D.max - D.hp);
});

test('sudden heat from turn 6, and a counter rattles the target', () => {
  const A = mk('moss', { trust: 60 }), B = mk('moss', { trust: 60 });
  const hits: number[] = [];
  for (let t = 1; t <= 7; t++) { A.hp = A.max; B.hp = B.max; A.en = B.en = 10; const before = B.hp; const o = resolveTurn(A, B, 'heavy', 'heavy', sure); hits.push(before - B.hp); if (t === 6) assert.ok(o.log.some(l => /Sudden heat/.test(l))); }
  assert.ok(hits[5] > hits[4] * 1.1, 'turn 6 hits harder than turn 5');
  assert.ok(hits[6] > hits[5], 'and turn 7 harder still');
});

test('every basic move beats exactly two and loses to exactly two', () => {
  const ms = Object.keys(BEATS);
  for (const m of ms) {
    assert.equal(BEATS[m].length, 2, m);
    assert.equal(ms.filter(o => beats(o, m)).length, 2, `${m} loses to two`);
  }
});
test('quick interrupts a heavy blow and leaves it off balance', () => {
  const A = mk('moss'), B = mk('moss');
  const out = resolveTurn(A, B, 'heavy', 'quick', sure);
  assert.equal(B.hp, B.max); assert.ok(A.hp < A.max); assert.ok(A.stagger);
  assert.ok(out.log.some(l => /interrupts/.test(l)));
});
test('feint baits a quick strike into missing; heavy smashes a guard', () => {
  let A = mk('pud'), B = mk('pud');
  resolveTurn(A, B, 'quick', 'feint', sure); assert.equal(B.hp, B.max); assert.ok(A.hp < A.max);
  A = mk('ember'); B = mk('ember'); const C = mk('ember'), D = mk('ember');
  resolveTurn(A, B, 'heavy', 'guard', sure); resolveTurn(C, D, 'sig', 'guard', sure);
  assert.ok(B.stagger, 'smashed guard staggers'); assert.equal(B.en, 4 + 2, 'no guard energy bonus when smashed');
});
test('combos: feint then heavy lands harder than a plain heavy', () => {
  const A = mk('moss'), B = mk('moss'), C = mk('moss'), D = mk('moss');
  A.en = C.en = 10;
  resolveTurn(A, B, 'feint', 'dodge', sure); // set up (dodged, no damage)
  assert.equal(comboOf(A, 'heavy')?.name, 'Crushing Blow'); assert.equal(comboOf(A, 'quick'), null);
  B.hp = B.max; A.en = 10;
  const o = resolveTurn(A, B, 'heavy', 'heavy', sure); resolveTurn(C, D, 'heavy', 'heavy', sure);
  assert.ok(o.log.some(l => /Combo!/.test(l)));
  assert.ok(B.max - B.hp > (D.max - D.hp) * 1.25);
});
test('the AI punishes a keeper who spams one move', () => {
  let rng = 1; const r = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);
  const A = mk('ember'), B = mk('ember');
  B.hist = ['heavy', 'heavy', 'heavy']; B.uses = { heavy: 4 }; B.en = 8;
  const c: Record<string, number> = {};
  for (let i = 0; i < 600; i++) { const m = aiPick(A, B, 'cautious', r, 0.85); c[m] = (c[m] || 0) + 1; }
  assert.ok((c.quick || 0) + (c.dodge || 0) > 300, JSON.stringify(c));
  assert.ok((c.guard || 0) < 60, JSON.stringify(c));
});
test('tells are honest when told to be, and bluff sometimes otherwise', () => {
  for (const m of ['heavy', 'quick', 'guard', 'feint', 'dodge'] as Move[]) assert.equal(tellFor(m, 'tricky', Math.random, 1), ({ heavy: 'windup', quick: 'bounce', guard: 'plant', feint: 'shifty', dodge: 'light' } as any)[m]);
  let lies = 0; for (let i = 0; i < 400; i++) if (tellFor('heavy', 'tricky') !== 'windup') lies++;
  assert.ok(lies > 160 && lies < 320, `${lies}`);
});
