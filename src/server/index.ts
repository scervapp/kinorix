// Kinorix game server. The browser sends intents; this server runs the rules and owns all state.
/* eslint-disable @typescript-eslint/no-explicit-any */
import './env.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { Game, freshState, clientView, publicPet, allPets, epitaphPrompt, type Ctx } from '../game/engine.js';
import { WEEK, BREED_LVL } from '../game/data.js';
import { SupabaseStore, MemoryStore, type Store, type PubPet } from './store.js';
import { petReply, aiEnabled } from './ai.js';
import { awardHonors } from '../game/honors.js';
import { initTournament, enter as tEnter, withdraw as tWithdraw, ready as tReady, view as tView, testFast as tTestFast, tickNow as tTick } from './tournament.js';
import { publicKeeper } from '../game/profile.js';
import { makeStripe, payInfo, createCheckout, handleWebhook, checkReturn, type PayDeps } from './pay.js';
import { boards } from './boards.js';
import { cleanSrc, cleanTrackData, TRACK, STAT_TYPES, markActive, markFirst, computeStats } from './analytics.js';
import crypto from 'node:crypto';
import { initFriends, friendsView, addByCode, resetCode, ping as fPing, challenge as fChallenge, accept as fAccept, decline as fDecline, cancel as fCancel } from './friends.js';
import { initArena, dropStaleLive, fightView, queueView, joinQueue, leaveQueue, pollQueue, liveMove, liveQuit, liveView, rooms } from './arena.js';

const PORT = +(process.env.PORT || 8787);
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const HCAPTCHA_SITE_KEY = process.env.HCAPTCHA_SITE_KEY || '';
const DEV = !SUPABASE_URL || !SERVICE_KEY;
// Last moment (ISO date or ms) a new player can still earn the Founding Tester badge.
const FOUNDING_UNTIL = process.env.FOUNDING_TESTER_UNTIL ? (Number(process.env.FOUNDING_TESTER_UNTIL) || Date.parse(process.env.FOUNDING_TESTER_UNTIL)) : undefined;
const TEST_TOOLS = process.env.ALLOW_TEST_TOOLS === '1' || DEV;
const WEB_DIR = path.resolve(process.env.WEB_DIR || 'dist/web');
// Password for the stats page (/stats.html). Without it the stats are off (except in local dev).
const ADMIN_KEY = process.env.ADMIN_KEY || '';

const store: Store = DEV ? new MemoryStore() : new SupabaseStore(SUPABASE_URL, SERVICE_KEY);
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || '';
const pay: PayDeps = { store, stripe: makeStripe(STRIPE_KEY), webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '', testMode: !/^(sk|rk)_live_/.test(STRIPE_KEY) };
const authClient = DEV ? null : createClient(SUPABASE_URL, SUPABASE_ANON_KEY || SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

/* ---------- auth ---------- */
const tokenCache = new Map<string, { uid: string; exp: number }>();
async function userFrom(req: http.IncomingMessage): Promise<string | null> {
  const h = req.headers.authorization || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) return null;
  if (DEV) return /^dev:[\w-]{4,64}$/.test(tok) ? tok.slice(4) : null;
  const c = tokenCache.get(tok);
  if (c && c.exp > Date.now()) return c.uid;
  const { data, error } = await authClient!.auth.getUser(tok);
  if (error || !data.user) return null;
  tokenCache.set(tok, { uid: data.user.id, exp: Date.now() + 5 * 60000 });
  if (tokenCache.size > 5000) tokenCache.clear();
  return data.user.id;
}

/** Guest (anonymous) accounts can't buy coins: if they lose the device, the coins would be gone. */
async function isGuest(req: http.IncomingMessage): Promise<boolean> {
  if (DEV) return false;
  const tok = (req.headers.authorization || '').slice(7);
  const { data } = await authClient!.auth.getUser(tok);
  return !data.user || !!(data.user as any).is_anonymous;
}
/** Where Stripe sends the player back to after paying. */
function baseUrl(req: http.IncomingMessage) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (CANONICAL_HOST) return 'https://' + CANONICAL_HOST;
  const o = String(req.headers.origin || '');
  return /^https?:\/\/[\w.:-]+$/.test(o) ? o : `http://localhost:${PORT}`;
}
async function readRaw(req: http.IncomingMessage, max = 1 << 20): Promise<Buffer> {
  let n = 0; const chunks: Buffer[] = [];
  for await (const c of req) { n += c.length; if (n > max) throw new Error('too large'); chunks.push(c as Buffer); }
  return Buffer.concat(chunks);
}

/* ---------- per-player lock and rate limit ---------- */
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(uid) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(uid, next);
  next.finally(() => { if (locks.get(uid) === next) locks.delete(uid); }).catch(() => {});
  return next;
}
const buckets = new Map<string, { n: number; t: number }>();
function limited(key: string, perSec: number, burst: number) {
  const now = Date.now(), b = buckets.get(key) || { n: burst, t: now };
  b.n = Math.min(burst, b.n + ((now - b.t) / 1000) * perSec); b.t = now;
  if (b.n < 1) { buckets.set(key, b); return true; }
  b.n -= 1; buckets.set(key, b); return false;
}

/* ---------- pantry total, cached briefly ---------- */
let pantryCache = { week: -1, total: 0, at: 0 };
async function pantryTotal(week: number) {
  if (pantryCache.week === week && Date.now() - pantryCache.at < 20000) return pantryCache.total;
  const total = await store.pantryTotal(week); pantryCache = { week, total, at: Date.now() }; return total;
}
const toOffer = (r: PubPet) => ({ ...r.snapshot, ownerId: r.owner_id, owner: r.owner_name || 'A player' });

/* ---------- the core: load, run, save ---------- */
interface RunOut { game: Game; version: number }
async function run(uid: string, fn: (g: Game) => Promise<void> | void, need: { studs?: boolean; defenders?: boolean } = {}): Promise<RunOut> {
  return withLock(uid, async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const loaded = (await store.load(uid)) || (await store.create(uid, freshState()));
      const S = loaded.state;
      const week = Math.floor(Date.now() / WEEK);
      const ctx: Ctx = { uid, now: Date.now(), testTools: TEST_TOOLS, pantryTotal: await pantryTotal(week), foundingUntil: FOUNDING_UNTIL };
      if (need.studs) ctx.studs = (await store.studs(uid, 12)).filter(r => r.lvl >= BREED_LVL).sort(() => Math.random() - 0.5).slice(0, 4).map(toOffer);
      if (need.defenders && S.pet) ctx.defenders = (await store.defenders(uid, S.pet.lvl, 20)).map(toOffer);
      const g = new Game(S, ctx);
      dropStaleLive(g);
      const coins0 = S.coins;

      // Apply messages from other players (arena results, stud fees).
      const inbox = await store.inboxAfter(uid, S.inboxMax || 0);
      if (inbox.length) { g.advance(); g.applyInbox(inbox); S.inboxMax = inbox[inbox.length - 1].id; }
      const coins1 = S.coins;

      await fn(g);
      awardHonors(g); // badges and ribbons for whatever just happened
      markActive(g); // analytics: daily active + day-N returns
      S.act = g.now;

      // Epitaphs for pets that died during this action.
      for (const { grave, why } of g.epitaphs) {
        const r = await petReply('You write short, heartfelt gravestone epitaphs for pets in a game. Plain text.', epitaphPrompt(grave, why), 8000);
        if (r.text) grave.epitaph = r.text.slice(0, 300);
      }

      const snapDue = !S.snapAt || g.now - S.snapAt > 3600e3;
      if (snapDue) S.snapAt = g.now;
      const ok = await store.save(uid, S, loaded.version);
      if (!ok) continue; // someone else saved first; redo on fresh state

      // Side effects after a successful save. Failures here are logged, not fatal.
      const side = async () => {
        if (coins1 !== coins0) await store.ledger([{ user_id: uid, delta: coins1 - coins0, balance: coins1, reason: 'inbox' }]);
        if (S.coins !== coins1) await store.ledger([{ user_id: uid, delta: S.coins - coins1, balance: S.coins, reason: fn.name || 'action' }]);
        if (g.events.length) await store.logEvents(g.events.map(e => ({ user_id: uid, pet_id: e.petId ?? null, type: e.type, data: e.data ?? {} })));
        if (g.inbox.length) await store.sendInbox(g.inbox);
        if (g.pantryAdd) { await store.pantryAdd(week, g.pantryAdd); pantryCache.at = 0; }
        await store.publishPets(uid, allPets(S).map(p => ({ pet_id: p.id, owner_id: uid, owner_name: S.name || 'A player', lvl: p.lvl, sp: p.sp, stud: !!p.stud && p.status === 'alive', alive: p.status === 'alive' && p.lvl >= 3, snapshot: publicPet(p) })));
        if (snapDue) await store.snapshot(uid, S, loaded.version + 1);
      };
      await side().catch(e => console.error('[side effects]', uid, e.message));
      return { game: g, version: loaded.version + 1 };
    }
    throw new Error('busy, try again');
  });
}

/* ---------- http helpers ---------- */
function send(res: http.ServerResponse, code: number, body: any, headers: Record<string, string> = {}) {
  const s = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(code, { 'content-type': typeof body === 'string' ? 'text/plain' : 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(s);
}
async function readJson(req: http.IncomingMessage): Promise<any> {
  let n = 0; const chunks: Buffer[] = [];
  for await (const c of req) { n += c.length; if (n > 16384) throw new Error('too large'); chunks.push(c as Buffer); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}
const reply = (o: RunOut, uid: string, extra: any = {}) => ({ state: clientView(o.game.S), fight: fightView(uid, o.game.S, Date.now()), queue: queueView(uid, Date.now()), msg: o.game.msg, msgMs: o.game.msgMs, pantryTotal: o.game.ctotal(), now: Date.now(), ...extra });

const profCache = new Map<string, { at: number; v: any }>();
const ACTIONS = new Set(['move', 'home', 'den', 'denoff', 'ration', 'forfeit', 'setup', 'tz', 'rename', 'hatch', 'again', 'switch', 'daily', 'starter', 'warm', 'hatchEgg', 'claimQ', 'claimC', 'seasonClaim', 'seasonBuy', 'title', 'buy', 'breed', 'search', 'feed', 'water', 'play', 'clean', 'train', 'spar', 'wake', 'comeback', 'forage', 'breedopen', 'stud', 'honor', 'tpl', 'tcoin', 'tlvl', 'fast', 'gift', 'unfriend']);

/* ---------- static files ---------- */
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.txt': 'text/plain', '.mp4': 'video/mp4', '.webm': 'video/webm', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.md': 'text/plain; charset=utf-8' };
function serveStatic(req: http.IncomingMessage, res: http.ServerResponse) {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  let f = path.join(WEB_DIR, path.normalize(u).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(WEB_DIR)) return send(res, 403, 'forbidden');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(WEB_DIR, u.endsWith('.html') ? u : 'index.html');
  if (!fs.existsSync(f)) return send(res, 404, 'Build the web client first: npm run build');
  const ext = path.extname(f), st = fs.statSync(f);
  // Art, clips, sounds and models are swapped by file name only on deploys, so cache them for a day.
  const cache = u.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : /^\/(art|audio)\//.test(u) && ext !== '.json' ? 'public, max-age=86400' : 'no-cache';
  const head: Record<string, string | number> = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': cache, 'accept-ranges': 'bytes', 'last-modified': st.mtime.toUTCString() };
  // iPhone/iPad Safari only plays video when byte-range requests get a 206 answer.
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '').trim());
  if (m && (m[1] || m[2])) {
    let a = m[1] ? +m[1] : Math.max(0, st.size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
    if (a >= st.size || a > b) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return void res.end(); }
    res.writeHead(206, { ...head, 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1 });
    if (req.method === 'HEAD') return void res.end();
    return void fs.createReadStream(f, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { ...head, 'content-length': st.size });
  if (req.method === 'HEAD') return void res.end();
  fs.createReadStream(f).pipe(res);
}

/* ---------- routes ---------- */
// Send people on any other address (old railway.app link, www) to the main domain, so guest saves
// and home-screen installs all live on one address. API calls are left alone.
const CANONICAL_HOST = (process.env.CANONICAL_HOST || '').toLowerCase();
const server = http.createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0].toLowerCase();
  if (CANONICAL_HOST && host && host !== CANONICAL_HOST && !url.startsWith('/api/') && (req.method === 'GET' || req.method === 'HEAD')) {
    res.writeHead(301, { location: `https://${CANONICAL_HOST}${req.url || '/'}` }); return void res.end();
  }
  try {
    if (!url.startsWith('/api/')) return serveStatic(req, res);
    if (url === '/api/health') return send(res, 200, { ok: true, store: store.kind, ai: aiEnabled() });
    if (url === '/api/stripe/webhook' && req.method === 'POST') {
      // Signed by Stripe; no player sign-in. Coins are granted from here.
      const r = await handleWebhook(pay, await readRaw(req), String(req.headers['stripe-signature'] || ''));
      return send(res, r.code, r.body);
    }
    // Leaderboards are public (the Discord bot posts them weekly): only names, levels and fight records.
    if (url === '/api/boards' && req.method === 'GET') {
      const ch = await store.kvGet('champion').catch(() => null);
      const b = await boards(store, ch?.value).catch(e => { console.error('[boards]', e.message); return null; });
      return send(res, 200, { boards: b });
    }
    if (url === '/api/admin/stats' && req.method === 'GET') {
      // Karl's stats page. Needs the ADMIN_KEY sent as a header, compared in constant time.
      const got = Buffer.from(String(req.headers['x-admin-key'] || '')), want = Buffer.from(ADMIN_KEY);
      const okKey = DEV || (ADMIN_KEY.length >= 12 && got.length === want.length && crypto.timingSafeEqual(got, want));
      if (limited('admin', 0.5, 5)) return send(res, 429, { error: 'Slow down a little.' });
      if (!okKey) return send(res, ADMIN_KEY ? 403 : 404, { error: ADMIN_KEY ? 'Wrong key.' : 'Stats are off. Set ADMIN_KEY (12+ characters) on the server.' });
      const days = Math.min(90, Math.max(1, Math.round(+(new URL(req.url || '/', 'http://x').searchParams.get('days') || 30)) || 30));
      const now = Date.now(), since = new Date(now - (days + 1) * 864e5).toISOString();
      const [evs, buys] = await Promise.all([store.eventsSince(STAT_TYPES, since), store.purchasesAll(since)]);
      return send(res, 200, computeStats(evs, buys, now, days), { 'cache-control': 'no-store' });
    }
    if (url === '/api/config') return send(res, 200, { dev: DEV, testTools: TEST_TOOLS, supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY, hcaptchaSiteKey: HCAPTCHA_SITE_KEY, ai: aiEnabled() });

    const uid = await userFrom(req);
    if (!uid) return send(res, 401, { error: 'Sign in first.' });
    if (limited(uid, 6, 20)) return send(res, 429, { error: 'Slow down a little.' });

    if (url === '/api/state' && req.method === 'GET') {
      const o = await run(uid, function state(g) { g.advance(); });
      return send(res, 200, reply(o, uid));
    }
    if (url === '/api/act' && req.method === 'POST') {
      const body = await readJson(req);
      const k = String(body.k || '');
      if (!ACTIONS.has(k)) return send(res, 400, { error: 'Unknown action.' });
      const named = { [k]: (g: Game) => {
        if (k !== 'setup' && !g.S.ageOk) return void g.say('Finish sign-up first.');
        const was = g.S.ageOk;
        g.act(k, body.a || {});
        if (k === 'setup' && !was && g.S.ageOk) {
          g.S.src = cleanSrc(body.a?.src);
          g.ev('signup', null, { src: g.S.src, teen: !!g.S.teenUntil });
        }
        markFirst(g, k);
      } }[k];
      const o = await run(uid, named, { studs: k === 'breedopen' });
      return send(res, 200, reply(o, uid));
    }
    if (url === '/api/fight' && req.method === 'GET') {
      // Polled about once a second while waiting for an opponent or for the rival to lock in.
      if (queueView(uid, Date.now())) { await pollQueue(uid); if (queueView(uid, Date.now())) return send(res, 200, { queue: queueView(uid, Date.now()), now: Date.now() }); }
      const lv = liveView(uid); if (lv) return send(res, 200, { fight: lv, now: Date.now() });
      const o = await run(uid, function fightPoll(g) { g.advance(); g.catchUp(); });
      return send(res, 200, reply(o, uid));
    }
    if (url === '/api/fight' && req.method === 'POST') {
      const body = await readJson(req), k = String(body.k || '');
      if (k === 'queue') {
        let o = await joinQueue(uid);
        if (!queueView(uid, Date.now()) && !o.game.msg) o = await run(uid, function fightState(g) { g.advance(); }); // matched at once
        return send(res, 200, reply(o, uid));
      }
      if (k === 'cancel') leaveQueue(uid);
      if (k === 'move' && await liveMove(uid, String(body.m || ''))) { const lv = liveView(uid); if (lv) return send(res, 200, { fight: lv, now: Date.now() }); }
      else if (k === 'forfeit' && await liveQuit(uid)) { /* live: fresh state below */ }
      else if (k === 'move' || k === 'forfeit') {
        const o = await run(uid, { [k]: (g: Game) => g.act(k, { m: body.m }) }[k]);
        return send(res, 200, reply(o, uid));
      }
      const o = await run(uid, function fightState(g) { g.advance(); });
      return send(res, 200, reply(o, uid));
    }
    if (url === '/api/friends/ping' && req.method === 'GET') return send(res, 200, { friends: fPing(uid), now: Date.now() });
    if (url === '/api/friends' && req.method === 'GET') return send(res, 200, { friends: await friendsView(uid), now: Date.now() });
    if (url === '/api/friends' && req.method === 'POST') {
      const body = await readJson(req), k = String(body.k || '');
      // Codes can't be guessed (32^6), and tries are slowed down anyway.
      if (k === 'add' && limited('fadd:' + uid, 0.05, 6)) return send(res, 429, { error: 'Too many tries. Wait a minute.' });
      if (k === 'challenge' && limited('fch:' + uid, 0.2, 4)) return send(res, 429, { error: 'One moment, then try again.' });
      const err = k === 'add' ? await addByCode(uid, String(body.code || ''))
        : k === 'newcode' ? (await resetCode(uid), '')
        : k === 'challenge' ? await fChallenge(uid, String(body.id || ''))
        : k === 'accept' ? await fAccept(uid)
        : k === 'decline' ? (fDecline(uid), '')
        : k === 'cancel' ? (fCancel(uid), '')
        : 'Unknown action.';
      const o = await run(uid, function friendsState(g) { g.advance(); });
      return send(res, 200, reply(o, uid, { friends: await friendsView(uid), error: err || null }));
    }
    if (url === '/api/tourney' && req.method === 'GET') {
      // If the game_kv table hasn't been created yet, the rest of the game keeps working.
      const tv = await tView(uid).catch(e => { console.error('[tourney view]', e.message); return null; });
      return send(res, 200, { tourney: tv, now: Date.now() });
    }
    if (url === '/api/tourney' && req.method === 'POST') {
      const body = await readJson(req), k = String(body.k || '');
      const err = k === 'enter' ? await tEnter(uid, String(body.name || '')) : k === 'withdraw' ? await tWithdraw(uid) : k === 'ready' ? await tReady(uid) : k === 'test' ? (await tTestFast(+body.scale || 1)) || (await tTick(), '') : 'Unknown action.';
      const o = await run(uid, function tourneyState(g) { g.advance(); });
      return send(res, 200, reply(o, uid, { tourney: await tView(uid), error: err || null }));
    }
    if (url === '/api/keeper' && req.method === 'POST') {
      // Another keeper's public profile (or your own, as others see it). Whitelisted fields only.
      const body = await readJson(req), id = body.id === 'me' ? uid : String(body.id || '');
      if (!/^[\w:-]{3,80}$/.test(id)) return send(res, 400, { error: 'No such keeper.' });
      const hit = profCache.get(id);
      if (hit && Date.now() - hit.at < 60000) return send(res, 200, { keeper: hit.v, mine: id === uid });
      const loaded = await store.load(id).catch(() => null);
      if (!loaded?.state?.ageOk) return send(res, 404, { error: 'That keeper could not be found.' });
      const v = publicKeeper(loaded.state);
      profCache.set(id, { at: Date.now(), v }); if (profCache.size > 500) profCache.delete(profCache.keys().next().value!);
      return send(res, 200, { keeper: v, mine: id === uid });
    }
    if (url === '/api/track' && req.method === 'POST') {
      // Small things only the browser sees (shares, Discord clicks). Whitelisted names, no free text.
      const body = await readJson(req), name = String(body.e || '');
      if (!TRACK.has(name) || limited('trk:' + uid, 0.5, 10)) return send(res, 200, { ok: false });
      await store.logEvents([{ user_id: uid, pet_id: null, type: name, data: cleanTrackData(body.d) }]).catch(e => console.error('[track]', e.message));
      return send(res, 200, { ok: true });
    }
    if (url === '/api/pay' && req.method === 'GET') {
      const loaded = await store.load(uid);
      return send(res, 200, await payInfo(pay, uid, loaded?.state || freshState(), await isGuest(req)));
    }
    if (url === '/api/pay' && req.method === 'POST') {
      if (limited('pay:' + uid, 0.2, 3)) return send(res, 429, { error: 'One moment, then try again.' });
      const body = await readJson(req), k = String(body.k || '');
      if (k === 'checkout') {
        const loaded = await store.load(uid);
        const r = await createCheckout(pay, uid, loaded?.state || freshState(), { pack: String(body.pack || ''), parentOk: body.parentOk === true, guest: await isGuest(req), baseUrl: baseUrl(req) });
        if (!r.error) store.logEvents([{ user_id: uid, pet_id: null, type: 'checkout', data: { pack: String(body.pack || '').slice(0, 16) } }]).catch(e => console.error('[track]', e.message));
        return send(res, r.error ? 400 : 200, r);
      }
      if (k === 'return') {
        const r = await checkReturn(pay, uid, String(body.session || ''));
        const o = await run(uid, function payReturn(g) { g.advance(); });
        return send(res, 200, reply(o, uid, { pay: r }));
      }
      return send(res, 400, { error: 'Unknown action.' });
    }
    if (url === '/api/chat' && req.method === 'POST') {
      if (limited('chat:' + uid, 0.5, 3)) return send(res, 429, { error: 'Your pet needs a second to think.' });
      const body = await readJson(req);
      // Two short locked steps around the AI call so the player isn't blocked while it thinks.
      let begin: ReturnType<Game['chatBegin']> = { ok: false };
      let o = await run(uid, function chat(g) { if (!g.S.ageOk) return; begin = g.chatBegin(body.text); });
      if (begin.ok && begin.prompt) {
        const r = await petReply(begin.system!, begin.prompt);
        o = await run(uid, function chatReply(g) {
          g.advance(); g.chatEnd(r.text);
          g.ev('ai_chat', g.S.pet, { ok: !!r.text, ms: r.ms, in: r.usage?.input ?? 0, out: r.usage?.output ?? 0 });
        });
      }
      return send(res, 200, reply(o, uid, { capped: !!(begin as any).capped }));
    }
    return send(res, 404, { error: 'Not found.' });
  } catch (e) {
    console.error('[error]', url, (e as Error).message);
    if (!res.headersSent) send(res, 500, { error: 'Something went wrong. Try again.' });
  }
});

initArena(run);
initFriends(store, run);
initTournament(store, run, TEST_TOOLS);
void rooms;
server.listen(PORT, () => {
  console.log(`Kinorix server on http://localhost:${PORT}  store=${store.kind}  ai=${aiEnabled() ? 'on' : 'off (set ANTHROPIC_API_KEY)'}  testTools=${TEST_TOOLS}`);
  console.log(`Payments: ${pay.stripe && pay.webhookSecret ? (pay.testMode ? 'Stripe TEST mode' : 'Stripe LIVE') : 'off (set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET)'}`);
  if (DEV) console.log('DEV mode: no Supabase keys set, using .data/dev-db.json and dev sign-in.');
});
