import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSrc, cleanTrackData, markActive, markFirst, computeStats } from '../src/server/analytics.js';

const DAY = 864e5, T0 = Date.UTC(2026, 11, 1, 12);
const iso = (t: number) => new Date(t).toISOString();
function fakeGame(S: any, now: number) { const events: any[] = []; return { S, now, events, ev(type: string, _p?: any, data?: any) { events.push({ type, data }); } }; }

test('sources are short clean tags', () => {
  assert.equal(cleanSrc('https://www.Reddit.com/r/x'), 'reddit.com');
  assert.equal(cleanSrc('reddit'), 'reddit');
  assert.equal(cleanSrc(''), 'direct');
  assert.equal(cleanSrc(undefined), 'direct');
  assert.equal(cleanSrc('<script>alert(1)</script>').includes('<'), false);
  assert.ok(cleanSrc('x'.repeat(200)).length <= 32);
});

test('browser event details keep only short, safe fields', () => {
  assert.deepEqual(cleanTrackData({ pack: 'starter', n: 3.7, Bad: 'x', email: 'a@b.com<>' }), { pack: 'starter', n: 4, email: 'ab.com' });
  assert.deepEqual(cleanTrackData('nope'), {});
});

test('active is logged once per day and per day since sign-up', () => {
  const S: any = { ageOk: T0 };
  let g = fakeGame(S, T0 + 1000); markActive(g); markActive(g);
  assert.deepEqual(g.events, [{ type: 'active', data: { d: 0 } }]);
  g = fakeGame(S, T0 + DAY + 1000); markActive(g);
  assert.deepEqual(g.events, [{ type: 'active', data: { d: 1 } }]);
  g = fakeGame({}, T0); markActive(g); // not signed up yet
  assert.equal(g.events.length, 0);
});

test('first use of a funnel action is logged once', () => {
  const S: any = { ageOk: T0 };
  const g = fakeGame(S, T0 + 5000);
  markFirst(g, 'feed'); markFirst(g, 'feed'); markFirst(g, 'rename');
  assert.equal(g.events.length, 1);
  assert.equal(g.events[0].data.k, 'feed');
});

test('stats: funnel, day 1 and day 7 returns, sources and money', () => {
  const now = T0 + 10 * DAY, ev: any[] = [];
  const add = (u: string, type: string, t: number, data: any = {}) => ev.push({ user_id: u, type, data, created_at: iso(t) });
  // a: reddit, plays day 0, 1 and 7, pays. b: friend, day 0 only. c: joined today (too new for returns).
  add('a', 'signup', T0, { src: 'reddit' }); add('a', 'active', T0, { d: 0 }); add('a', 'hatch', T0 + 60e3); add('a', 'first', T0 + 120e3, { k: 'feed' });
  add('a', 'active', T0 + DAY + 3600e3, { d: 1 }); add('a', 'active', T0 + 7 * DAY + 3600e3, { d: 7 }); add('a', 'store_view', T0 + 7 * DAY + 4000e3);
  add('b', 'signup', T0 + 1000, { src: 'friend', teen: true }); add('b', 'active', T0 + 1000, { d: 0 }); add('b', 'hatch', T0 + 9000);
  add('c', 'signup', now - 3600e3, { src: 'reddit' }); add('c', 'active', now - 3600e3, { d: 0 });
  add('old', 'active', now - 1000, { d: 40 }); // joined before analytics: active, not in the funnel
  const buys: any[] = [
    { session_id: 's1', user_id: 'a', pack: 'p', coins: 100, amount_cents: 499, currency: 'usd', status: 'paid', teen: false, parent_ok: false, payment_intent: 'pi', livemode: true, created_at: iso(T0 + 8 * DAY) },
    { session_id: 's2', user_id: 'b', pack: 'p', coins: 100, amount_cents: 499, currency: 'usd', status: 'paid', teen: true, parent_ok: true, payment_intent: 'pi2', livemode: false, created_at: iso(T0 + 8 * DAY) },
  ];
  const s = computeStats(ev, buys, now, 30);
  assert.equal(s.signups, 3);
  assert.equal(s.teens, 1);
  assert.equal(s.activeToday, 2);
  assert.deepEqual(s.retention.d1, { eligible: 2, back: 1, pct: 50 });
  assert.deepEqual(s.retention.d7, { eligible: 2, back: 1, pct: 50 });
  const f = Object.fromEntries(s.funnel.map(x => [x.label, x.n]));
  assert.equal(f['Hatched a Kino'], 2);
  assert.equal(f['Fed it'], 1);
  assert.equal(f['Saw the coin packs'], 1);
  assert.equal(f['Paid'], 1);
  assert.equal(s.sources[0].src, 'reddit');
  assert.equal(s.sources[0].signups, 2);
  assert.equal(s.money.paidCents, 499); // the test-mode purchase is not revenue
  assert.equal(s.money.testPurchases, 1);
  assert.equal(s.daily[0].day, iso(now).slice(0, 10));
});
