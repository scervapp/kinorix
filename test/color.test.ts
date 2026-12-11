import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genome, cross } from '../src/game/engine.js';
import { COLORS, palOf, kinoColor } from '../src/game/color.js';

test('new Kinos carry two known color alleles', () => {
  for (let i = 0; i < 200; i++) { const g: any = genome('ember'); assert.equal(g.pal.length, 2); assert.ok(COLORS[g.pal[0]] && COLORS[g.pal[1]]); }
});
test('Kinos born before color genes keep one fixed, non-shiny color', () => {
  const old = { id: 'abc-123', sp: 'pud', genes: { pattern: ['plain', 'plain'] } };
  assert.deepEqual(palOf(old), palOf({ ...old }));
  assert.ok(!kinoColor(old).shiny);
  assert.equal(kinoColor(old).filter, kinoColor({ ...old }).filter);
});
test('eggs inherit one color allele from each parent, shinies are rare', () => {
  const a: any = genome('ember'), b: any = genome('moss'); a.pal = ['prism', 'prism']; b.pal = ['ink', 'ink'];
  let shinyEggs = 0;
  for (let i = 0; i < 2000; i++) { const { g }: any = cross(a, b); if (g.pal.includes('prism')) shinyEggs++; }
  assert.ok(shinyEggs > 1850, `prism parent passes its color: ${shinyEggs}`);
  const c: any = genome('air'), d: any = genome('air'); c.pal = d.pal = ['natural', 'natural'];
  let s = 0; for (let i = 0; i < 5000; i++) { const { g }: any = cross(c, d); if (g.pal.some((x: string) => COLORS[x].shiny)) s++; }
  assert.ok(s > 30 && s < 150, `about 1 in 60 eggs mutates to shiny: ${s}`);
});
test('old parents without color genes still breed', () => {
  const a: any = genome('ember'), b: any = genome('ember'); delete a.pal; delete b.pal;
  const { g }: any = cross(a, b, { id: 'x1', sp: 'ember' }, { id: 'y2', sp: 'ember' });
  assert.ok(COLORS[g.pal[0]] && COLORS[g.pal[1]]);
});
