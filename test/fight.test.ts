import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFighter, resolveTurn, blocked, obeyChance } from '../src/game/fight.js';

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
