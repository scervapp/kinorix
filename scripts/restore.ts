// Pet restore tool.
//   npm run restore -- <user_id>                    list saved copies for a player
//   npm run restore -- <user_id> <history_id>        put that copy back as the live save
//   npm run restore -- <user_id> <history_id> <pet_id>   bring back one pet from that copy, keep everything else
import { createClient } from '@supabase/supabase-js';

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const [uid, hid, petId] = process.argv.slice(2);
if (!uid) { console.log('usage: npm run restore -- <user_id> [history_id] [pet_id]'); process.exit(1); }

if (!hid) {
  const { data, error } = await db.from('state_history').select('id, version, created_at, state->pet->>name, state->pet->>lvl').eq('user_id', uid).order('created_at', { ascending: false }).limit(48);
  if (error) throw error;
  console.table(data);
  process.exit(0);
}
const { data: snap, error: e1 } = await db.from('state_history').select('state').eq('id', hid).eq('user_id', uid).single();
if (e1) throw e1;
const { data: live, error: e2 } = await db.from('player_state').select('state, version').eq('user_id', uid).single();
if (e2) throw e2;

let next = snap.state;
if (petId) {
  next = live.state;
  const all = (s: any) => [s.pet, ...(s.roster || [])].filter(Boolean);
  const pet = all(snap.state).find((p: any) => p.id === petId);
  if (!pet) throw new Error('pet not in that copy');
  if (all(next).some((p: any) => p.id === petId && p.status === 'alive')) throw new Error('pet is already alive');
  if (next.pet && next.pet.id === petId) next.pet = pet;
  else { next.roster = (next.roster || []).filter((p: any) => p.id !== petId); next.roster.push(pet); }
  next.graves = (next.graves || []).filter((g: any) => g.petId !== petId);
  next.log.unshift({ t: Date.now(), s: `${pet.name} was restored by the Kinorix team.` });
}
next.last = Date.now(); // don't charge offline decay for the time it was lost
const { error: e3, data: upd } = await db.from('player_state').update({ state: next, version: live.version + 1 }).eq('user_id', uid).eq('version', live.version).select('version');
if (e3 || !upd?.length) throw new Error('restore failed or the player saved at the same moment; run it again');
await db.from('event_log').insert({ user_id: uid, pet_id: petId || null, type: 'restore', data: { history_id: hid } });
console.log('Restored.');
