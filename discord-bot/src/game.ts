// Read-only view of the game's shared records (Supabase table game_kv: tourney, champion, hall).
// The bot also keeps its own small record, key "discord_bot", so it never repeats a post after a restart.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Entry { name: string; keeper: string; sp: string; lvl: number }
export interface Match { a: number | null; b: number | null; w: number | null; st: string; note?: string; died?: boolean }
export interface Tourney {
  week: string; status: 'signup' | 'running' | 'title' | 'done' | 'cancelled';
  entries: Entry[]; rounds: Match[][]; pool: number; min: number; test?: boolean; winner?: number | null;
  sched: { close: number; rounds: number[]; title: number; end: number; window: number };
  title: { champ: { name: string; keeper: string; streak: number }; challenger: number; st: string; result?: string } | null;
}
export interface Champ { name: string; keeper: string; sp: string; lvl: number; streak: number; since: string }
export interface HallRow { week: string; note: string; winner: { name: string; keeper: string } | null; entries: number }

let db: SupabaseClient | null = null;
export function initGame(url?: string, key?: string) {
  if (url && key) db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return !!db;
}
export const gameConnected = () => !!db;

async function get<T>(key: string): Promise<T | null> {
  if (!db) return null;
  const r = await db.from('game_kv').select('value').eq('key', key).maybeSingle();
  if (r.error) throw new Error(`game_kv ${key}: ${r.error.message}`);
  return r.data ? (r.data as any).value as T : null;
}
export const getTourney = () => get<Tourney>('tourney');
export const getChampion = () => get<Champ>('champion');
export const getHall = async () => (await get<HallRow[]>('hall')) || [];

/** The bot's own memory of what it already posted. */
export interface BotState { seen: string[] }
let memState: BotState | null = null;
export async function loadState(): Promise<BotState | null> {
  if (!db) return memState;
  return get<BotState>('discord_bot');
}
export async function saveState(s: BotState) {
  s.seen = s.seen.slice(-500);
  memState = s;
  if (!db) return;
  const r = await db.from('game_kv').upsert({ key: 'discord_bot', value: s, version: 1, updated_at: new Date().toISOString() });
  if (r.error) console.error('[bot state]', r.error.message);
}
