// Persistence. SupabaseStore is production; MemoryStore lets the game run locally with no setup.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

export interface Loaded { state: any; version: number }
export interface PubPet { pet_id: string; owner_id: string; owner_name: string; lvl: number; sp: string; stud: boolean; alive: boolean; snapshot: any; updated_at?: string }
export interface InboxItem { id: number; user_id: string; kind: string; data: any; created_at?: string }

export interface Purchase { session_id: string; user_id: string; pack: string; coins: number; amount_cents: number; currency: string; status: string; teen: boolean; parent_ok: boolean; payment_intent: string | null; livemode: boolean; created_at?: string; paid_at?: string | null }

export interface Store {
  kind: string;
  load(uid: string): Promise<Loaded | null>;
  create(uid: string, state: any): Promise<Loaded>;
  /** Saves only if the stored version still equals `version`. Returns false on a conflict. */
  save(uid: string, state: any, version: number): Promise<boolean>;
  inboxAfter(uid: string, afterId: number): Promise<InboxItem[]>;
  sendInbox(items: { userId: string; kind: string; data: any }[]): Promise<void>;
  pantryTotal(week: number): Promise<number>;
  pantryAdd(week: number, n: number): Promise<void>;
  publishPets(uid: string, rows: PubPet[]): Promise<void>;
  defenders(uid: string, lvl: number, limit: number): Promise<PubPet[]>;
  studs(uid: string, limit: number): Promise<PubPet[]>;
  /** Published Kinos of these keepers (friends list). */
  petsByOwners(uids: string[]): Promise<PubPet[]>;
  /** Every published Kino (alive or not), newest first, for leaderboards. */
  allPublic(limit: number): Promise<PubPet[]>;
  logEvents(rows: { user_id: string; pet_id: string | null; type: string; data: any }[]): Promise<void>;
  /** Analytics: logged events of these types since `since` (ISO time), oldest first. */
  eventsSince(types: string[], since: string): Promise<{ user_id: string; type: string; data: any; created_at: string }[]>;
  /** Analytics: every real-money purchase row created since `since` (ISO time). */
  purchasesAll(since: string): Promise<Purchase[]>;
  ledger(rows: { user_id: string; delta: number; balance: number; reason: string }[]): Promise<void>;
  snapshot(uid: string, state: any, version: number): Promise<void>;
  /** Shared records (tournament, champion). put saves only if the stored version equals `version` (0 = new). */
  kvGet(key: string): Promise<{ value: any; version: number } | null>;
  kvPut(key: string, value: any, version: number): Promise<boolean>;
  /* Real-money purchases (Stripe). Coins are only granted by purchaseGrant, once per session. */
  purchaseCreate(row: Purchase): Promise<void>;
  purchaseGet(sessionId: string): Promise<Purchase | null>;
  /** Purchases since `since` (ISO time) that are paid, or still open and created after `openSince`. */
  purchasesSince(uid: string, since: string, openSince: string): Promise<Purchase[]>;
  purchaseGrant(sessionId: string, paymentIntent: string | null, parentOk: boolean, amountCents: number): Promise<boolean>;
  purchaseExpire(sessionId: string): Promise<void>;
  purchaseRevoke(paymentIntent: string, status: 'refunded' | 'disputed'): Promise<boolean>;
}

/* ---------------- Supabase ---------------- */
export class SupabaseStore implements Store {
  kind = 'supabase';
  db: SupabaseClient;
  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  private ok<T>(r: { data: T; error: any }, what: string): T { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; }
  async load(uid: string) {
    const r = await this.db.from('player_state').select('state, version').eq('user_id', uid).maybeSingle();
    const d = this.ok(r, 'load') as any;
    return d ? { state: d.state, version: d.version } : null;
  }
  async create(uid: string, state: any) {
    const r = await this.db.from('player_state').insert({ user_id: uid, state, version: 1 }).select('state, version').single();
    if (r.error) { const again = await this.load(uid); if (again) return again; throw new Error('create: ' + r.error.message); }
    return { state: r.data.state, version: r.data.version };
  }
  async save(uid: string, state: any, version: number) {
    const r = await this.db.from('player_state').update({ state, version: version + 1, display_name: state.name ?? null, updated_at: new Date().toISOString() }).eq('user_id', uid).eq('version', version).select('version');
    const d = this.ok(r, 'save') as any[];
    return d.length === 1;
  }
  async inboxAfter(uid: string, afterId: number) {
    const r = await this.db.from('inbox').select('id, user_id, kind, data, created_at').eq('user_id', uid).gt('id', afterId).order('id').limit(100);
    return this.ok(r, 'inbox') as InboxItem[];
  }
  async sendInbox(items: { userId: string; kind: string; data: any }[]) {
    if (!items.length) return;
    this.ok(await this.db.from('inbox').insert(items.map(i => ({ user_id: i.userId, kind: i.kind, data: i.data }))), 'sendInbox');
  }
  async pantryTotal(week: number) {
    const r = await this.db.from('pantry').select('total').eq('week', week).maybeSingle();
    return (this.ok(r, 'pantry') as any)?.total ?? 0;
  }
  async pantryAdd(week: number, n: number) { if (n > 0) this.ok(await this.db.rpc('pantry_add', { w: week, n }), 'pantryAdd'); }
  async publishPets(uid: string, rows: PubPet[]) {
    if (rows.length) this.ok(await this.db.from('public_pets').upsert(rows.map(r => ({ ...r, updated_at: new Date().toISOString() }))), 'publishPets');
  }
  async defenders(uid: string, lvl: number, limit: number) {
    const r = await this.db.from('public_pets').select('*').eq('alive', true).neq('owner_id', uid).gte('lvl', Math.max(1, lvl - 3)).lte('lvl', lvl + 3).order('updated_at', { ascending: false }).limit(limit);
    return this.ok(r, 'defenders') as PubPet[];
  }
  async studs(uid: string, limit: number) {
    const r = await this.db.from('public_pets').select('*').eq('alive', true).eq('stud', true).neq('owner_id', uid).order('updated_at', { ascending: false }).limit(limit);
    return this.ok(r, 'studs') as PubPet[];
  }
  async petsByOwners(uids: string[]) {
    if (!uids.length) return [];
    const r = await this.db.from('public_pets').select('*').in('owner_id', uids).limit(400);
    return this.ok(r, 'petsByOwners') as PubPet[];
  }
  async allPublic(limit: number) {
    const r = await this.db.from('public_pets').select('*').order('updated_at', { ascending: false }).limit(limit);
    return this.ok(r, 'allPublic') as PubPet[];
  }
  async logEvents(rows: any[]) { if (rows.length) this.ok(await this.db.from('event_log').insert(rows), 'events'); }
  async eventsSince(types: string[], since: string) {
    // Paged: Supabase returns at most 1000 rows per request. Capped so a stats page can never run away.
    const out: any[] = [];
    for (let at = 0; at < 300000; at += 1000) {
      const r = await this.db.from('event_log').select('user_id, type, data, created_at').in('type', types).gte('created_at', since).order('id', { ascending: true }).range(at, at + 999);
      const rows = this.ok(r, 'eventsSince') as any[];
      out.push(...rows);
      if (rows.length < 1000) break;
    }
    return out;
  }
  async purchasesAll(since: string) { return this.ok(await this.db.from('purchases').select('*').gte('created_at', since), 'purchasesAll') as Purchase[]; }
  async ledger(rows: any[]) { if (rows.length) this.ok(await this.db.from('coin_ledger').insert(rows), 'ledger'); }
  async snapshot(uid: string, state: any, version: number) { this.ok(await this.db.from('state_history').insert({ user_id: uid, state, version }), 'snapshot'); }
  async kvGet(key: string) {
    const r = this.ok(await this.db.from('game_kv').select('value, version').eq('key', key).maybeSingle(), 'kvGet');
    return r ? { value: (r as any).value, version: (r as any).version } : null;
  }
  async kvPut(key: string, value: any, version: number) {
    if (version === 0) { const r = await this.db.from('game_kv').insert({ key, value, version: 1 }); if (r.error) { if (r.error.code === '23505') return false; throw new Error('kvPut: ' + r.error.message); } return true; }
    const r = this.ok(await this.db.from('game_kv').update({ value, version: version + 1, updated_at: new Date().toISOString() }).eq('key', key).eq('version', version).select('key'), 'kvPut');
    return (r as any[]).length === 1;
  }
  async purchaseCreate(row: Purchase) { this.ok(await this.db.from('purchases').insert(row), 'purchaseCreate'); }
  async purchaseGet(sessionId: string) { return this.ok(await this.db.from('purchases').select('*').eq('session_id', sessionId).maybeSingle(), 'purchaseGet') as Purchase | null; }
  async purchasesSince(uid: string, since: string, openSince: string) {
    const r = await this.db.from('purchases').select('*').eq('user_id', uid).gte('created_at', since).in('status', ['paid', 'open']);
    return (this.ok(r, 'purchasesSince') as Purchase[]).filter(x => x.status === 'paid' || new Date(x.created_at!) >= new Date(openSince));
  }
  async purchaseGrant(sessionId: string, paymentIntent: string | null, parentOk: boolean, amountCents: number) {
    return !!this.ok(await this.db.rpc('grant_purchase', { p_session: sessionId, p_pi: paymentIntent, p_parent_ok: parentOk, p_amount: amountCents }), 'purchaseGrant');
  }
  async purchaseExpire(sessionId: string) { this.ok(await this.db.from('purchases').update({ status: 'expired' }).eq('session_id', sessionId).eq('status', 'open'), 'purchaseExpire'); }
  async purchaseRevoke(paymentIntent: string, status: 'refunded' | 'disputed') {
    return !!this.ok(await this.db.rpc('revoke_purchase', { p_pi: paymentIntent, p_status: status }), 'purchaseRevoke');
  }
}

/* ---------------- Memory (local dev; saved to .data/dev-db.json) ---------------- */
export class MemoryStore implements Store {
  kind = 'memory';
  file: string;
  d: { players: Record<string, Loaded>; inbox: InboxItem[]; pantry: Record<string, number>; pets: Record<string, PubPet>; events: any[]; ledger: any[]; history: any[]; seq: number };
  constructor(file = path.resolve('.data/dev-db.json')) {
    this.file = file;
    try { this.d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { this.d = { players: {}, inbox: [], pantry: {}, pets: {}, events: [], ledger: [], history: [], seq: 0 }; }
  }
  private flushT: any = null;
  private flush() {
    if (this.flushT) return;
    this.flushT = setTimeout(() => { this.flushT = null; fs.mkdirSync(path.dirname(this.file), { recursive: true }); this.d.events = this.d.events.slice(-2000); this.d.history = this.d.history.slice(-200); fs.writeFileSync(this.file, JSON.stringify(this.d)); }, 200);
  }
  async load(uid: string) { const x = this.d.players[uid]; return x ? structuredClone(x) : null; }
  async create(uid: string, state: any) { this.d.players[uid] = { state: structuredClone(state), version: 1 }; this.flush(); return structuredClone(this.d.players[uid]); }
  async save(uid: string, state: any, version: number) {
    const x = this.d.players[uid]; if (!x || x.version !== version) return false;
    this.d.players[uid] = { state: structuredClone(state), version: version + 1 }; this.flush(); return true;
  }
  async inboxAfter(uid: string, afterId: number) { return this.d.inbox.filter(i => i.user_id === uid && i.id > afterId).slice(0, 100); }
  async sendInbox(items: any[]) { for (const i of items) this.d.inbox.push({ id: ++this.d.seq, user_id: i.userId, kind: i.kind, data: i.data, created_at: new Date().toISOString() }); this.flush(); }
  async pantryTotal(week: number) { return this.d.pantry[week] || 0; }
  async pantryAdd(week: number, n: number) { this.d.pantry[week] = (this.d.pantry[week] || 0) + n; this.flush(); }
  async publishPets(_uid: string, rows: PubPet[]) { for (const r of rows) this.d.pets[r.pet_id] = { ...r, updated_at: new Date().toISOString() }; this.flush(); }
  async defenders(uid: string, lvl: number, limit: number) { return Object.values(this.d.pets).filter(p => p.alive && p.owner_id !== uid && p.lvl >= lvl - 3 && p.lvl <= lvl + 3).slice(0, limit); }
  async petsByOwners(uids: string[]) { const set = new Set(uids); return Object.values(this.d.pets).filter(p => set.has(p.owner_id)); }
  async studs(uid: string, limit: number) { return Object.values(this.d.pets).filter(p => p.alive && p.stud && p.owner_id !== uid).slice(0, limit); }
  async allPublic(limit: number) { return Object.values(this.d.pets).slice(0, limit); }
  async logEvents(rows: any[]) { this.d.events.push(...rows.map(r => ({ ...r, created_at: r.created_at || new Date().toISOString() }))); this.flush(); }
  async eventsSince(types: string[], since: string) { const t = new Set(types); return this.d.events.filter(e => t.has(e.type) && e.created_at >= since); }
  async purchasesAll(since: string) { return Object.values(this.buys).filter(r => r.created_at! >= since); }
  async ledger(rows: any[]) { this.d.ledger.push(...rows); this.flush(); }
  async kvGet(key: string) { const kv = ((this.d as any).kv ||= {}); return kv[key] ? structuredClone(kv[key]) : null; }
  async kvPut(key: string, value: any, version: number) {
    const kv = ((this.d as any).kv ||= {}), cur = kv[key];
    if ((cur ? cur.version : 0) !== version) return false;
    kv[key] = { value: structuredClone(value), version: version + 1 }; this.flush(); return true;
  }
  private get buys(): Record<string, Purchase> { return ((this.d as any).purchases ||= {}); }
  async purchaseCreate(row: Purchase) { if (this.buys[row.session_id]) throw new Error('duplicate'); this.buys[row.session_id] = { ...row, created_at: row.created_at || new Date().toISOString() }; this.flush(); }
  async purchaseGet(sessionId: string) { const r = this.buys[sessionId]; return r ? { ...r } : null; }
  async purchasesSince(uid: string, since: string, openSince: string) {
    return Object.values(this.buys).filter(r => r.user_id === uid && r.created_at! >= since && (r.status === 'paid' || (r.status === 'open' && r.created_at! >= openSince)));
  }
  async purchaseGrant(sessionId: string, paymentIntent: string | null, parentOk: boolean, amountCents: number) {
    const r = this.buys[sessionId];
    if (!r || !['open', 'expired'].includes(r.status) || r.amount_cents !== amountCents) return false;
    Object.assign(r, { status: 'paid', paid_at: new Date().toISOString(), payment_intent: paymentIntent, parent_ok: parentOk });
    await this.sendInbox([{ userId: r.user_id, kind: 'purchase', data: { coins: r.coins, pack: r.pack, session: r.session_id } }]);
    return true;
  }
  async purchaseExpire(sessionId: string) { const r = this.buys[sessionId]; if (r && r.status === 'open') { r.status = 'expired'; this.flush(); } }
  async purchaseRevoke(paymentIntent: string, status: 'refunded' | 'disputed') {
    const r = Object.values(this.buys).find(x => x.payment_intent === paymentIntent && x.status === 'paid'); if (!r) return false;
    r.status = status;
    await this.sendInbox([{ userId: r.user_id, kind: 'refund', data: { coins: r.coins, pack: r.pack, session: r.session_id } }]);
    return true;
  }
  async snapshot(uid: string, state: any, version: number) { this.d.history.push({ user_id: uid, state, version, created_at: new Date().toISOString() }); this.flush(); }
}
