// Nightly backup: dumps every table to backups/<date>/<table>.json. Run with the server's env vars.
// Supabase Pro also keeps daily backups; this is a second copy you control.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const dir = `backups/${new Date().toISOString().slice(0, 10)}`;
fs.mkdirSync(dir, { recursive: true });
for (const t of ['player_state', 'public_pets', 'inbox', 'coin_ledger', 'pantry', 'game_kv', 'purchases', 'state_history']) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(t).select('*').range(from, from + 999);
    if (error) throw new Error(`${t}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  fs.writeFileSync(`${dir}/${t}.json`, JSON.stringify(rows));
  console.log(`${t}: ${rows.length} rows`);
}
console.log('Backup written to', dir);
