// First-party analytics. Events go into our own event_log table (no third-party trackers, nothing sent to
// ad networks: the game is 13+). Rows carry only the account id, never names or emails.
// The stats page (/stats.html) reads the summary from /api/admin/stats with the ADMIN_KEY.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Purchase } from './store.js';

const DAY = 864e5;

/** Where a new player came from: a short lowercase tag like "reddit", "friend", "discord.com" or "direct". */
export function cleanSrc(v: unknown): string {
  const s = String(v ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0].replace(/[^a-z0-9._-]/g, '').slice(0, 32);
  return s || 'direct';
}

/** Events the browser may report (things the server can't see, like shares). Anything else is dropped. */
export const TRACK = new Set(['invite_share', 'invite_copy', 'photo', 'discord_click', 'install', 'store_view', 'pack_tap']);

/** Tidy the small detail object a browser event may carry: a few short text or number fields. */
export function cleanTrackData(d: any): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (!d || typeof d !== 'object') return out;
  for (const [k, v] of Object.entries(d).slice(0, 4)) {
    if (!/^[a-z]{1,12}$/.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v);
    else if (typeof v === 'string') out[k] = v.replace(/[^\w .:-]/g, '').slice(0, 24);
  }
  return out;
}

/** Actions whose first use marks a step in the new-player funnel. */
export const FIRST_ACTS = new Set(['feed', 'water', 'play', 'clean', 'train', 'spar', 'search', 'breed', 'forage']);

interface G { S: any; now: number; ev(type: string, p?: any, data?: any): void }

/**
 * Once per UTC day and once per day-since-sign-up, log an 'active' event. The first gives daily active
 * players; the second gives day 1 / day 7 / day 30 returns that don't depend on the time zone.
 */
export function markActive(g: G) {
  const S = g.S; if (!S || !S.ageOk) return;
  const day = Math.floor(g.now / DAY), d = Math.max(0, Math.floor((g.now - S.ageOk) / DAY));
  const a = (S.seen ||= { day: -1, d: -1 });
  if (a.day === day && a.d === d) return;
  a.day = day; a.d = d;
  g.ev('active', null, { d });
}

/** First time a keeper uses one of the funnel actions. */
export function markFirst(g: G, k: string) {
  if (!FIRST_ACTS.has(k) || !g.S?.ageOk) return;
  const f = (g.S.firsts ||= {});
  if (f[k]) return;
  f[k] = g.now;
  g.ev('first', null, { k, d: Math.max(0, Math.floor((g.now - g.S.ageOk) / DAY)) });
}

/** Event types the stats page reads. */
export const STAT_TYPES = ['signup', 'active', 'hatch', 'first', 'battle', 'checkout', 'purchase', ...TRACK];

type Ev = { user_id: string; type: string; data: any; created_at: string };
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * The numbers on the stats page, all from events in the last `days` days.
 * Players who signed up before analytics existed have no 'signup' event, so they count as active
 * players but not in the sign-up funnel or the return rates.
 */
export function computeStats(evs: Ev[], buys: Purchase[], now: number, days: number) {
  const since = now - days * DAY;
  type U = { src: string; at: number; teen: boolean; ds: Set<number>; steps: Set<string>; buyer: boolean };
  const users = new Map<string, U>();
  const dau = new Map<string, Set<string>>(), counts: Record<string, { n: number; who: Set<string> }> = {};
  const signupsByDay = new Map<string, number>();

  for (const e of evs) {
    const t = Date.parse(e.created_at);
    if (!(t >= since)) continue;
    const c = (counts[e.type] ||= { n: 0, who: new Set() }); c.n++; c.who.add(e.user_id);
    if (e.type === 'signup') {
      users.set(e.user_id, { src: cleanSrc(e.data?.src), at: t, teen: !!e.data?.teen, ds: new Set([0]), steps: new Set(['signup']), buyer: false });
      signupsByDay.set(dayKey(t), (signupsByDay.get(dayKey(t)) || 0) + 1);
    }
  }
  for (const e of evs) {
    const t = Date.parse(e.created_at);
    if (!(t >= since)) continue;
    if (e.type === 'active') { const k = dayKey(t); (dau.get(k) || dau.set(k, new Set()).get(k)!).add(e.user_id); }
    const u = users.get(e.user_id); if (!u) continue;
    if (e.type === 'active') u.ds.add(Math.max(0, Math.floor((t - u.at) / DAY)));
    else if (e.type === 'hatch') u.steps.add('hatch');
    else if (e.type === 'first') u.steps.add('first_' + e.data?.k);
    else if (e.type === 'battle') u.steps.add('battle');
    else if (e.type === 'checkout') u.steps.add('checkout');
    else if (TRACK.has(e.type)) u.steps.add(e.type);
  }

  const live = buys.filter(b => b.livemode && b.status === 'paid');
  const paidBy = new Map<string, number>();
  for (const b of live) paidBy.set(b.user_id, (paidBy.get(b.user_id) || 0) + b.amount_cents);
  for (const [id, u] of users) if (paidBy.has(id)) { u.buyer = true; u.steps.add('paid'); }

  const all = [...users.values()];
  const has = (s: string) => all.filter(u => u.steps.has(s)).length;
  const ret = (list: U[], n: number) => { const old = list.filter(u => now - u.at >= (n + 1) * DAY); return { eligible: old.length, back: old.filter(u => u.ds.has(n)).length, pct: pct(old.filter(u => u.ds.has(n)).length, old.length) }; };
  const funnel = [
    ['Signed up', all.length],
    ['Hatched a Kino', has('hatch')],
    ['Fed it', has('first_feed')],
    ['Trained', has('first_train')],
    ['Sparred', has('first_spar')],
    ['Came back on day 1', all.filter(u => u.ds.has(1)).length],
    ['Came back on day 7', all.filter(u => u.ds.has(7)).length],
    ['Saw the coin packs', has('store_view')],
    ['Tapped a coin pack', has('pack_tap')],
    ['Started a checkout', has('checkout')],
    ['Paid', has('paid')],
  ].map(([label, n]) => ({ label, n, pct: pct(n as number, all.length) }));

  const srcs = new Map<string, U[]>();
  for (const u of all) (srcs.get(u.src) || srcs.set(u.src, []).get(u.src)!).push(u);
  const sources = [...srcs.entries()].map(([src, list]) => ({
    src, signups: list.length, hatched: pct(list.filter(u => u.steps.has('hatch')).length, list.length),
    d1: ret(list, 1).pct, d7: ret(list, 7).pct, buyers: list.filter(u => u.buyer).length,
  })).sort((a, b) => b.signups - a.signups);

  const daily: { day: string; signups: number; active: number }[] = [];
  for (let t = Math.floor(since / DAY) * DAY; t <= now; t += DAY) { const k = dayKey(t); daily.push({ day: k, signups: signupsByDay.get(k) || 0, active: dau.get(k)?.size || 0 }); }

  const ev = (k: string) => ({ times: counts[k]?.n || 0, players: counts[k]?.who.size || 0 });
  const cents = live.reduce((t, b) => t + b.amount_cents, 0);
  return {
    days, from: new Date(since).toISOString(), now: new Date(now).toISOString(),
    signups: all.length, teens: all.filter(u => u.teen).length,
    activeToday: dau.get(dayKey(now))?.size || 0,
    active7: new Set(evs.filter(e => e.type === 'active' && Date.parse(e.created_at) >= now - 7 * DAY).map(e => e.user_id)).size,
    retention: { d1: ret(all, 1), d7: ret(all, 7), d30: ret(all, 30) },
    funnel, sources, daily: daily.reverse(),
    sharing: { invite_share: ev('invite_share'), invite_copy: ev('invite_copy'), photo: ev('photo'), discord_click: ev('discord_click'), install: ev('install') },
    money: {
      paidCents: cents, purchases: live.length, buyers: paidBy.size,
      testPurchases: buys.filter(b => !b.livemode && b.status === 'paid').length,
      refunded: buys.filter(b => b.livemode && (b.status === 'refunded' || b.status === 'disputed')).length,
      storeViewers: ev('store_view').players, packTappers: ev('pack_tap').players, checkouts: ev('checkout').times,
    },
  };
}
