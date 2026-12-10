// Every minute: read the live tournament from the game and post reminders and results. Each post has a key,
// remembered in game_kv "discord_bot", so nothing is posted twice, even across restarts.
import { ChannelType, EmbedBuilder, GuildScheduledEventEntityType, GuildScheduledEventPrivacyLevel, type Guild, type NewsChannel, type TextChannel } from 'discord.js';
import { CH, ROLE } from './blueprint.js';
import { findText, COLOR } from './setup.js';
import { gameConnected, getChampion, getHall, getTourney, loadState, saveState, type BotState, type Tourney } from './game.js';
import { ts, weekSchedule } from './schedule.js';

const LATE = 20 * 60000; // a reminder more than 20 minutes late (bot was down) is skipped, not posted late
let state: BotState | null = null;

interface Post { key: string; ch: string; text: string; title?: string; ping?: boolean; announce?: boolean }

const name = (T: Tourney, i: number | null) => i == null ? 'nobody' : `**${T.entries[i].name}** (${T.entries[i].keeper})`;

/** All the posts that should exist by `now`, each with a stable key. */
export async function due(now: number, gameUrl: string): Promise<Post[]> {
  const out: Post[] = [];
  const w = weekSchedule(now);
  const T = gameConnected() ? await getTourney().catch(e => (console.error('[feed]', e.message), null)) : null;
  const live = T && T.week === w.week && !T.test ? T : null;
  const n = live ? live.entries.length : null, min = live?.min ?? 8;
  const count = n == null ? '' : ` **${n}** keeper${n === 1 ? ' has' : 's have'} entered so far (${min} needed).`;
  const at = (t: number, key: string, p: Omit<Post, 'key'>) => { if (now >= t && now < t + LATE) out.push({ key: `${w.week}:${key}`, ...p }); };

  // Clock reminders
  at(w.openNotice, 'open', { ch: CH.tourney, ping: true, title: 'Sign-ups are open', text: `This weekend's Ultimate Tournament is taking entries until ${ts(w.close, 'F')}. Lv20+ Kino and 150 coins to enter, under the Fight tab.\n${gameUrl}` });
  at(w.friday, 'friday', { ch: CH.tourney, ping: true, title: 'Sign-ups close tomorrow at noon ET', text: `Last full day to enter your Kino.${count}\n${gameUrl}` });
  at(w.lastCall, 'lastcall', { ch: CH.tourney, ping: true, title: 'Last call: 2 hours to sign up', text: `Sign-ups close ${ts(w.close, 'R')}.${count}\n${gameUrl}` });

  // Weekly leaderboards, Monday 12:30 ET, in the Hall of Legends.
  if (now >= w.openNotice + 30 * 60000 && now < w.openNotice + 30 * 60000 + LATE) {
    const text = boardsText(await getBoards(gameUrl).catch(e => (console.error('[boards]', e.message), null)), gameUrl);
    if (text) out.push({ key: `${w.week}:boards`, ch: CH.legends, title: 'This week\'s top Kinos', text });
  }

  if (!live) return out;
  const T2 = live;

  // Entries
  T2.entries.forEach((e, i) => out.push({ key: `${w.week}:entry:${i}:${e.name}`, ch: CH.tourney, text: `🗡️ ${e.keeper} entered **${e.name}** (Lv${e.lvl}). ${i + 1}/${min}${i + 1 >= min ? ' — the tournament is on!' : ''}` }));

  if (T2.status === 'cancelled') out.push({ key: `${w.week}:cancelled`, ch: CH.tourney, ping: true, title: 'Tournament called off', text: `Only ${n} keeper${n === 1 ? '' : 's'} entered (${min} needed), so this weekend is off and entry fees are refunded. See you next week.` });

  if (T2.rounds.length) {
    const first = T2.rounds[0].filter(m => m.a != null && m.b != null).map(m => `${name(T2, m.a)} vs ${name(T2, m.b)}`);
    out.push({ key: `${w.week}:bracket`, ch: CH.tourney, ping: true, announce: true, title: `The bracket is set: ${n} Kinos enter`, text: `Round 1 opens ${ts(T2.sched.rounds[0], 'F')}. Be online and press Fight within 30 minutes.\n\n${first.join('\n') || 'Everyone has a bye this round.'}\n\nOnly the strongest bloodline survives. ${gameUrl}` });
    T2.rounds.forEach((round, r) => {
      const start = T2.sched.rounds[r], last = r === T2.rounds.length - 1;
      const label = last ? 'The final' : r === T2.rounds.length - 2 ? 'The semi-finals' : `Round ${r + 1}`;
      at(start - 15 * 60000, `soon:${r}`, { ch: CH.tourney, ping: true, title: `${label} opens in 15 minutes`, text: `Fighters, get online: the window opens ${ts(start, 't')} and closes 30 minutes later. ${gameUrl}` });
      round.forEach((m, i) => {
        if (m.st !== 'done' || m.note === 'bye') return;
        const loser = m.w === m.a ? m.b : m.a;
        const how = m.note === 'fell' ? `💀 ${name(T2, loser)} fell in battle.` : m.note === 'no show' ? 'Neither keeper showed up. Nobody advances.' : m.note === 'walkover' ? `${name(T2, loser)} didn't show up.` : `${name(T2, loser)} was beaten but survives.`;
        out.push({ key: `${w.week}:m:${r}:${i}`, ch: CH.tourney, text: `**${label}:** ${name(T2, m.w)} wins. ${how}` });
        if (m.died && loser != null) out.push({ key: `${w.week}:fallen:${r}:${i}`, ch: CH.legends, text: `🕯️ **${T2.entries[loser].name}**, Lv${T2.entries[loser].lvl} Kino of ${T2.entries[loser].keeper}, fell in the ${label.toLowerCase()} of the week of ${T2.week}. Remembered in the Legend Hall.` });
      });
    });
  }
  if (T2.title) {
    const X = T2.title;
    out.push({ key: `${w.week}:title:set`, ch: CH.tourney, ping: true, announce: true, title: 'Title match tonight', text: `${name(T2, X.challenger)} won the bracket and challenges the champion **${X.champ.name}** (${X.champ.keeper}, ${X.champ.streak}-week reign) at ${ts(T2.sched.title, 't')}.` });
    at(T2.sched.title - 15 * 60000, 'title:soon', { ch: CH.tourney, ping: true, title: 'Title match in 15 minutes', text: `**${X.champ.name}** vs ${name(T2, X.challenger)}. ${gameUrl}` });
  }
  if (T2.status === 'done') {
    const hall = await getHall().catch(() => []), champ = await getChampion().catch(() => null);
    const row = hall.find(h => h.week === T2.week);
    const note = row?.note || T2.title?.result || 'The weekend is over.';
    out.push({ key: `${w.week}:done`, ch: CH.tourney, announce: true, title: 'Ultimate Tournament results', text: `${note}${champ ? `\n\n👑 Champion: **${champ.name}** (${champ.keeper}), ${champ.streak} week${champ.streak === 1 ? '' : 's'}.` : ''}` });
    if (champ) out.push({ key: `${w.week}:legend`, ch: CH.legends, title: `Week of ${T2.week}`, text: `👑 **${champ.name}** (Lv${champ.lvl}, keeper ${champ.keeper}) holds the Kinorix title, ${champ.streak} week${champ.streak === 1 ? '' : 's'} running.\n${note}` });
  }
  return out;
}

/** The game's public leaderboards (real players only). */
export async function getBoards(gameUrl: string): Promise<Boards | null> {
  const r = await fetch(`${gameUrl.replace(/\/$/, '')}/api/boards`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`boards ${r.status}`);
  return ((await r.json()) as { boards: Boards | null }).boards;
}
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Boards { champions: any[]; ladder: { label: string; list: any[] }[]; fastest: any[]; bloodlines: any[] }
const MEDAL = ['🥇', '🥈', '🥉', '4.', '5.'];
/** Top 5 of each board as one Discord post, or '' when every board is still empty. */
export function boardsText(B: Boards | null, gameUrl: string) {
  if (!B) return '';
  const who = (x: any) => `**${x.name}** (${x.keeper}, Lv${x.lvl})`;
  const part = (title: string, rows: string[]) => rows.length ? `__${title}__\n${rows.map((r, i) => `${MEDAL[i] || `${i + 1}.`} ${r}`).join('\n')}` : '';
  const parts = [
    part('👑 Champions and slayers', B.champions.slice(0, 5).map(x => `${who(x)}: ${[x.titles && `${x.titles} title${x.titles > 1 ? 's' : ''}`, x.slays && `${x.slays} slain`, x.defenses && `${x.defenses} defenses`].filter(Boolean).join(', ')}`)),
    ...B.ladder.filter(L => L.list.length).map(L => part(`🪜 Ranked, ${L.label}`, L.list.slice(0, 3).map(x => `${who(x)}: ${x.rw}-${x.rl}`))),
    part('⚡ Fastest knockouts', B.fastest.slice(0, 5).map(x => `${who(x)}: KO in ${x.fast} turns (avg ${x.avg})`)),
    part('🧬 Top bloodlines', B.bloodlines.slice(0, 5).map(L => `**${L.line} line** (${L.keeper}): ${L.titles ? `${L.titles} titles, ` : ''}${L.w} wins, ${L.slays} slain, gen ${L.gen}`)),
  ].filter(Boolean);
  return parts.length ? `${parts.join('\n\n')}\n\nFull boards in the Fight tab: ${gameUrl}` : '';
}

async function send(g: Guild, p: Post) {
  const ch = findText(g, p.ch) as TextChannel | NewsChannel | undefined;
  if (!ch) return;
  const role = p.ping ? g.roles.cache.find(r => r.name === ROLE.tourneyPing) : undefined;
  const ping = role ? `<@&${role.id}>` : '';
  const msg = await ch.send({
    allowedMentions: { roles: role ? [role.id] : [] },
    ...(p.title
      ? { content: ping || undefined, embeds: [new EmbedBuilder().setTitle(p.title).setDescription(p.text).setColor(COLOR)] }
      : { content: [ping, p.text].filter(Boolean).join(' ') }),
  });
  if (p.announce) {
    const ann = findText(g, CH.announcements);
    if (ann) {
      const a = await ann.send({ embeds: [new EmbedBuilder().setTitle(p.title || 'Kinorix').setDescription(p.text).setColor(COLOR)] });
      if (ann.type === ChannelType.GuildAnnouncement) await a.crosspost().catch(() => {});
    }
  }
  return msg;
}

/** A Discord event for the weekend, so it shows in the server's Events list with an "Interested" button. */
async function ensureEvent(g: Guild, now: number, gameUrl: string) {
  const w = weekSchedule(now);
  if (now < w.open || now > w.close) return;
  const events = await g.scheduledEvents.fetch();
  if (events.some(e => e.name.includes(w.week))) return;
  await g.scheduledEvents.create({
    name: `Ultimate Weekend Tournament (${w.week})`,
    scheduledStartTime: new Date(w.satStart), scheduledEndTime: new Date(w.end),
    privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly, entityType: GuildScheduledEventEntityType.External,
    entityMetadata: { location: gameUrl },
    description: 'Live single-elimination fights where defeat is permanent. Sign up in the game by Saturday noon ET (Lv20+ Kino, 150 coins). Round times depend on the number of entries; the title match is Sunday 8 PM ET.',
  }).catch(e => console.error('[event]', e.message));
}

export async function tick(g: Guild, gameUrl: string) {
  const now = Date.now();
  const posts = await due(now, gameUrl);
  if (!state) {
    state = (await loadState()) || { seen: [] };
    // First run ever: don't flood the server with everything that already happened.
    if (!state.seen.length) { state.seen = posts.filter(p => !p.key.includes(':open') && !p.key.includes(':friday') && !p.key.includes(':lastcall') && !p.key.includes(':soon')).map(p => p.key); await saveState(state); }
  }
  let changed = false;
  for (const p of posts) {
    if (state.seen.includes(p.key)) continue;
    state.seen.push(p.key); changed = true;
    await send(g, p).catch(e => console.error('[post]', p.key, e.message));
  }
  if (changed) await saveState(state);
  await ensureEvent(g, now, gameUrl);
}
