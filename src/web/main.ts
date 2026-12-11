// @ts-nocheck
// Kinorix web client. It shows state and sends intents; the server decides every outcome.
import { createClient } from '@supabase/supabase-js';
import { SP, EL, ROLE, REG, POW, ELD, FOODS, QDEF, CGOAL, CMIL, SHOP, GENES, UNL, GLABEL, BEATS, BREED_LVL, SPAR_CAP, MAX_LVL, STUD_FEE, STUD_REWARD, FREE_CHAT_PER_DAY, need, powKey } from '../game/data';
import { Game, TRAIN_FAIL_EN, FIRST_STEPS, FIRST_GIFT, inDen, HEARTS, heartsOf, nextHeartAt, RATION_MS, RATION_TO, speciesName, plevel, slots, living, allPets, expr, eggHints, dayKey, wakeCost } from '../game/engine';
import { kinoColor, COLORS } from '../game/color';
import { petSvg, eggSvg, backdrop, stagePhoto, stateFilter, fightPhoto, kinoMedia, kinoStill, MEDIA_V, tintAttr, upgrade3D, grab3D, reuse3D } from './art';
import { closeupRibbons, rackSvg, fightRibbons, badgeShelf, announceHonors } from './honors';
import { audio } from './audio';
import { ic, iconize } from './icons';
import * as fx from './fx';
import { bubbleHtml } from './bubble';
import * as keeper from './keeper';
import { BEATS as MOVE_BEATS, COMBOS, TELL_TEXT, TELL_MOVES } from '../game/fight';
import * as press from './press';
import * as drills from './drills';
import * as landing from './landing';
import { STATS, STAT_NAME, STAT_ICON, STAT_DESC, statsOf, budget, total, shown, statMult } from '../game/stats';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let CFG = null, sb = null, TOKEN = '', S = null, PANTRY = 0, SKEW = 0, busy = false;
let FOOD = false, TRAIN = false, REGPICK = false, BREED = false, pickSp = 'ember', sceneKey = '', bubbleT = 0, bubbleTxt = '';
const now = () => Date.now() + SKEW;
const today = () => dayKey(S, now());

/* ---------------- network ---------------- */
// Sign-in tokens last an hour and phones pause the refresh timer while the app is in the background.
// So always ask Supabase for the current token (it refreshes an expired one from the saved session),
// and on a 401 force one refresh and retry before giving up. Only a failed refresh signs you out.
async function freshToken(force = false) {
  if (!sb) return TOKEN;
  try {
    const { data } = force ? await sb.auth.refreshSession() : await sb.auth.getSession();
    if (data.session) TOKEN = data.session.access_token;
    else if (force) return '';
  } catch { if (force) return ''; }
  return TOKEN;
}
async function api(path, body, retried = false) {
  await freshToken();
  const r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + TOKEN }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && !retried && sb && await freshToken(true)) return api(path, body, true);
  if (r.status === 401) { await signOut(); throw new Error('signed out'); }
  if (!r.ok) { audio.error(); toast(d.error || 'Something went wrong.'); throw new Error(d.error || r.status); }
  if (d.state) { S = d.state; PANTRY = d.pantryTotal || 0; SKEW = (d.now || Date.now()) - Date.now(); }
  if ('fight' in d) setFight(d.fight);
  if ('queue' in d) QUEUE = d.queue || null;
  if (d.tourney) { TOUR = d.tourney; TLAST = Date.now(); }
  if (d.friends) gotFriends(d.friends);
  if (d.error) toast(d.error);
  if (d.msg) say(d.msg, d.msgMs);
  return d;
}
/** Analytics for things only the browser sees (shares, Discord clicks). Fire and forget: never blocks or toasts. */
const TRACKED = new Set();
function track(e, d = {}, once = false) {
  if (!S || !S.ageOk || (once && TRACKED.has(e))) return;
  TRACKED.add(e);
  freshToken().then(() => fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + TOKEN }, body: JSON.stringify({ e, d }), keepalive: true })).catch(() => {});
}
let LASTTAP = null;
async function act(k, a = {}) {
  if (busy && k !== 'move') return;
  busy = true;
  const unbusy = press.busy(LASTTAP); LASTTAP = null;
  const before = S && S.pet ? snapPet(S.pet) : null;
  try { await api('act', { k, a }); audio.action(k, S); } catch { /* toast shown */ } finally { busy = false; unbusy(); }
  if (before && S.pet && S.pet.id === before.id && GAIN_ACTS.includes(k)) floatGains(before, S.pet);
  if (before && S.pet && S.pet.id === before.id && GAIN_ACTS.includes(k)) fx.care(k);
  if (!S.ageOk) return showSetup();
  render();
}
/* ---------------- first minute: hatch moment and First Steps ---------------- */
const EGG_TINT = { ember: '#FF8A3D', moss: '#6DBB5A', pud: '#56C8F5', air: '#C9D4FF' };
let HATCH = null; // { n: taps so far, sp, name } while the keeper is cracking their first egg
function startHatch() {
  HATCH = { n: 0, sp: pickSp, name: ($('petname')?.value || '').trim() };
  sceneKey = ''; renderScreen(); audio.action?.('play', S);
}
async function tapEgg() {
  if (!HATCH || busy) return;
  HATCH.n++; sceneKey = ''; renderScreen();
  if (navigator.vibrate) navigator.vibrate(HATCH.n >= 3 ? [30, 40, 60] : 20);
  if (HATCH.n < 3) return;
  const h = HATCH; HATCH = null; sceneKey = '';
  await act('hatch', { sp: h.sp, name: h.name });
  fx.studio(h.sp, true); setTimeout(() => fx.levelUp(true), 60);
}
const STEP_TXT = { feed: n => `Feed ${n}`, play: n => `Play with ${n}`, spar: n => `Try a first spar (it's safe)` };
const STEP_GO = { feed: 'data-ui="feed"', play: 'data-act="play"', spar: 'data-act="spar"' }, STEP_BTN = { feed: 'Feed', play: 'Play', spar: 'Spar' };
const STEP_SEL = { feed: '[data-ui="feed"]', play: '[data-act="play"]', spar: '#sparb' };
let firstSeen = +(localStorage.getItem('kinorix-first-seen') || 0);
/** The First Steps card on Home and the glow on the button it points at. */
function renderFirst(p) {
  const F = S.first, el = $('fsteps'); if (!el) return;
  document.querySelectorAll('#acts .guide').forEach(b => b.classList.remove('guide'));
  const recent = F && F.done && now() - F.done < 10 * 60e3;
  if (!F || (F.done && !recent)) { el.hidden = true; return; }
  el.hidden = false;
  const dots = FIRST_STEPS.map((_, i) => `<i class="${i < F.i ? 'on' : i === F.i ? 'now' : ''}"></i>`).join('');
  if (F.done) el.dataset.k = 'done', el.innerHTML = `<div class="fs-head"><b>First steps complete</b><span class="fs-dots">${dots}</span></div><p>Welcome gift: <b class="fs-coin">+${FIRST_GIFT} coins</b>. Daily tasks in More pay out every day.</p>`;
  else {
    const st = FIRST_STEPS[F.i], last = F.i === FIRST_STEPS.length - 1, pay = [st.coins && `+${st.coins} coins`, st.xp && `+${st.xp} XP`, last && 'welcome gift'].filter(Boolean).join(' · ');
    const k = `${F.i}`; if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = `<div class="fs-body"><div class="fs-head"><b>First steps ${F.i + 1}/${FIRST_STEPS.length}</b><span class="fs-dots">${dots}</span></div><p>${esc(STEP_TXT[st.k](p.name))}</p><b class="fs-coin">${pay}</b></div><button class="btn fs-go" ${STEP_GO[st.k]}>${STEP_BTN[st.k]}</button>`; }
    const b = document.querySelector(STEP_SEL[st.k]); if (b && !B()) b.classList.add('guide');
  }
  // A step just paid out: a banner on the Kino screen (the spar step celebrates on the fight result instead).
  const got = F.got;
  if (got && got.i > firstSeen) {
    firstSeen = got.i; localStorage.setItem('kinorix-first-seen', String(got.i));
    if (!B() && !got.gift) stepBanner(`Step ${got.i} done`, [got.coins && `+${got.coins} coins`, got.xp && `+${got.xp} XP`].filter(Boolean).join('  '));
  }
}
function stepBanner(t, sub) {
  const scr = $('screen'); if (!scr) return;
  scr.querySelectorAll('.stepban').forEach(e => e.remove());
  const e = document.createElement('div'); e.className = 'stepban'; e.innerHTML = `<b>${esc(t)}</b><span>${esc(sub)}</span>`;
  scr.appendChild(e); setTimeout(() => e.remove(), 2600);
}
/** What a finished fight paid, as reward chips. */
function rewardChips(b) {
  const g = b.gain; if (!g) return '';
  const gift = g.first?.gift || 0, coins = g.coins - gift;
  const chips = [g.xp && `<span class="rw xp">+${g.xp} XP</span>`, coins > 0 && `<span class="rw coin">+${coins} coins</span>`, g.lvl && `<span class="rw lvl">Level ${g.lvl}!</span>`].filter(Boolean).join('');
  return `<div class="rewards">${chips}</div>${gift ? `<div class="rw gift"><b>First steps complete</b><span>Welcome gift +${gift} coins</span></div>` : ''}`;
}

/* ---------------- progress feedback: floating gains, XP bar, level-up moment ---------------- */
const GAIN_ACTS = ['feed', 'water', 'play', 'clean', 'train'];
const totalXp = p => { let t = p.xp; for (let l = 1; l < p.lvl; l++) t += need(l); return t; };
const snapPet = p => ({ ...statsOf(p), id: p.id, xp: totalXp(p), trust: p.trust, hunger: p.hunger, thirst: p.thirst, mood: p.mood, clean: p.clean, energy: p.energy, power: p.power || 0 });
/** Little "+2 XP", "+1 bond" chips that rise off the Kino after a care action, so every tap visibly counts. */
function floatGains(o, p) {
  const n = snapPet(p), chips = [];
  const d = k => Math.round(n[k] - o[k]);
  if (d('xp') > 0) chips.push(['xp', `+${d('xp')} XP`]);
  if (n.trust - o.trust >= 0.5) chips.push(['bond', `+${Math.max(1, d('trust'))} bond ♥`]);
  for (const k of STATS) { const g = shown(n[k]) - shown(o[k]); if (g > 0) chips.push(['pow', `+${g} ${STAT_NAME[k]}`]); }
  for (const [k, lbl] of [['hunger', 'Hunger'], ['thirst', 'Thirst'], ['clean', 'Clean'], ['mood', 'Mood']]) if (d(k) >= 5) { chips.push(['meter', `+${d(k)} ${lbl}`]); break; }
  if (d('mood') <= -5) chips.push(['bad', `${d('mood')} Mood`]);
  const scr = $('screen'); if (!scr || !chips.length) return;
  scr.querySelectorAll('.gain').forEach(e => e.remove()); // a fast second tap replaces the first tap's chips
  chips.slice(0, 3).forEach(([c, t], i) => { const e = document.createElement('b'); e.className = 'gain ' + c; e.textContent = t; e.style.animationDelay = i * 0.15 + 's'; e.style.bottom = `calc(40% + ${i * 32}px)`; scr.appendChild(e); setTimeout(() => e.remove(), 1900 + i * 150); });
}
/** The next thing this Kino is growing toward, so the XP bar always points at a reward. */
function nextMilestone(p) {
  const ex = expr(p.genes, p.lvl);
  const gene = Object.entries(UNL).filter(([k, [a]]) => a > p.lvl && ex[k] && ex[k] !== 'none' && ex[k] !== 'plain').sort((x, y) => x[1][0] - y[1][0])[0];
  const cand = [];
  if (gene) cand.push([gene[1][0], `starts growing ${GLABEL[gene[0]].toLowerCase()}`]);
  if (!p.stage) cand.push([5, 'evolves (your care picks the form)']);
  else if (p.stage === 1) cand.push([30, `becomes an elder`]);
  if (p.lvl < BREED_LVL) cand.push([BREED_LVL, 'can breed']);
  if (p.lvl < MAX_LVL) cand.push([MAX_LVL, 'can become a legend']);
  const [l, t] = cand.sort((a, b) => a[0] - b[0])[0] || [];
  return l ? `Lv ${l}: ${t}` : 'Top level reached';
}
const NEEDS = [
  ['thirst', 22, ['*licks the empty bowl* …water?', 'So thirsty…', '*pants* Water, please?']],
  ['hunger', 22, ['*tummy rumbles*', 'Is it snack time? It feels like snack time.', '*stares at the food bowl*']],
  ['health', 40, ['*shivers* I don\'t feel so good…', '*curls up, feverish*']],
  ['clean', 18, ['*scratches* I\'m all itchy.', 'Ugh, I smell like a swamp.']],
  ['mood', 20, ['Are you still there?', '*sighs and looks at you*', 'Play with me? Just for a bit?']],
];
let lastNeed = 0;
const NEED_EM = { thirst: 'water', hunger: 'feed', health: 'heal', clean: 'clean', mood: 'sad' };
/** Between taps, a Kino that needs something says so, so the meters feel like a creature asking, not numbers. */
function askForNeeds() {
  const p = S && S.pet; if (!p || p.status !== 'alive' || B() || TAB !== 'home' || Date.now() < bubbleT + 6000 || Date.now() - lastNeed < 40000) return;
  if (p.koUntil > now() || inDen(S, now())) return;
  const hit = NEEDS.find(([k, lim]) => p[k] < lim); if (!hit) return;
  lastNeed = Date.now(); say(hit[2][(Math.random() * hit[2].length) | 0], 5000, NEED_EM[hit[0]]); audio.action('need', S);
}
/** Compact stat strip: icon and value for each stat, then points used of the level's budget. */
function statRow(p) { const st = statsOf(p); return STATS.map(k => `<span title="${esc(STAT_NAME[k] + ': ' + STAT_DESC[k])}">${STAT_ICON[k]} ${shown(st[k])}</span>`).join('') + `<small title="Stat points used of this level's budget. 3 more every level.">${shown(total(p))}/${budget(p)} pts</small>`; }
let LVLUP = null; // { id, lvl, until, html } while the level-up moment is showing
const seenLvl = {};
/** Watch the active Kino's level; when it goes up (after any fight has closed), play the level-up moment. */
function watchLevel() {
  const p = S && S.pet; if (!p || p.status !== 'alive') return;
  const seen = seenLvl[p.id], was = seen?.lvl; if (was == null || p.lvl < was) { seenLvl[p.id] = { lvl: p.lvl, stage: p.stage }; return; }
  if (p.lvl === was || B() || TAB !== 'home') return; // hold the moment until the Kino is on screen
  const evolved = p.stage > seen.stage; seenLvl[p.id] = { lvl: p.lvl, stage: p.stage };
  const gained = p.lvl - was, big = evolved || Math.floor(p.lvl / 5) > Math.floor(was / 5);
  const ex = expr(p.genes, p.lvl), grew = Object.entries(UNL).filter(([k, [a]]) => a > was && a <= p.lvl && ex[k] !== 'none' && ex[k] !== 'plain').map(([k]) => `${ex[k]} ${GLABEL[k].toLowerCase()}`);
  const sub = evolved ? `Now a ${speciesName(p)}${grew.length ? `, growing ${grew.join(', ')}` : ''}` : grew.length ? `Growing in: ${grew.join(', ')}` : big ? `${esc(p.name)} is getting bigger and stronger` : nextMilestone(p);
  LVLUP = { until: Date.now() + (big ? 4200 : 3000), html: `<div class="lvlup${big ? ' big' : ''}"><i class="rays"></i><div><small>${evolved ? `${esc(p.name)} evolved!` : big ? `${esc(p.name)} grew!` : 'Level up!'}</small><b>Lv ${p.lvl}</b>${gained > 1 ? `<small>+${gained} levels</small>` : ''}<em>${esc(sub)}</em></div></div>` };
  showLvlUp(); fx.levelUp(big);
}
function showLvlUp() {
  const scr = $('screen'); if (!scr || !LVLUP || Date.now() > LVLUP.until) { LVLUP = null; return; }
  if (scr.querySelector('.lvlup')) return;
  scr.insertAdjacentHTML('beforeend', LVLUP.html);
  const el = scr.querySelector('.lvlup'); setTimeout(() => { el.remove(); }, LVLUP.until - Date.now());
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }

/* ---------------- sign-in ---------------- */
async function boot() {
  iconize(document.body);
  CFG = await fetch('/api/config').then(r => r.json());
  if (CFG.dev) {
    let id = localStorage.getItem('kinorix-dev-id');
    if (!id) { id = 'dev-' + Math.random().toString(36).slice(2, 10); localStorage.setItem('kinorix-dev-id', id); }
    TOKEN = 'dev:' + id; return start();
  }
  sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((_e, session) => { TOKEN = session?.access_token || ''; });
  const { data } = await sb.auth.getSession();
  if (data.session) { TOKEN = data.session.access_token; return start(); }
  showSignIn();
}
// hCaptcha (when enabled in Supabase Auth): guest and email sign-in need a fresh token each time.
let captchaId = null, captchaToken = '';
function loadCaptcha() {
  return new Promise(res => {
    if (window.hcaptcha) return res();
    window.__hcaptchaReady = res;
    const sc = document.createElement('script');
    sc.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&onload=__hcaptchaReady'; sc.async = true;
    document.head.appendChild(sc);
  });
}
function resetCaptcha() { captchaToken = ''; if (captchaId != null) window.hcaptcha.reset(captchaId); }
// New visitors see the landing page first; "I already have an account" and sign-in errors come here.
let landingDone = false;
function showSignIn(msg = '') {
  if (!landingDone && !msg) { landingDone = true; return landing.show(); }
  $('game').hidden = true; const g = $('gate'); g.hidden = false;
  const needCaptcha = !!CFG.hcaptchaSiteKey;
  g.innerHTML = `<h1>Kinorix</h1><p>Raise a Kino that remembers how you treat it. Battle, breed and build a bloodline with other players.</p>
  ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
  ${needCaptcha ? '<div id="captcha" style="margin:12px 0"></div>' : ''}
  <div class="actions" style="flex-direction:column;align-items:stretch">
    <button class="btn" id="guest">Play now as a guest</button>
    <button class="btn alt" id="google">Continue with Google</button>
  </div>
  <form class="row" id="magic"><input type="email" id="email" placeholder="Email for a sign-in link" required><button class="btn alt">Send link</button></form>
  <p class="note">Guests can link an email later to keep their Kinos on another device.</p>`;
  if (needCaptcha) loadCaptcha().then(() => { captchaId = window.hcaptcha.render('captcha', { sitekey: CFG.hcaptchaSiteKey, callback: t => { captchaToken = t; }, 'expired-callback': () => { captchaToken = ''; } }); });
  const token = () => { if (needCaptcha && !captchaToken) { toast('Please complete the captcha first.'); return null; } return captchaToken || undefined; };
  $('guest').onclick = async () => {
    const t = token(); if (t === null) return;
    const { data, error } = await sb.auth.signInAnonymously({ options: { captchaToken: t } });
    if (error) { resetCaptcha(); return showSignIn(error.message); }
    TOKEN = data.session.access_token; start();
  };
  $('google').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } });
  $('magic').onsubmit = async e => {
    e.preventDefault(); const t = token(); if (t === null) return;
    const { error } = await sb.auth.signInWithOtp({ email: $('email').value, options: { emailRedirectTo: location.origin, captchaToken: t } });
    resetCaptcha(); showSignIn(error ? error.message : 'Check your email for the sign-in link.');
  };
}
landing.init({ sb: () => sb, cfg: () => CFG, start: () => start(), signIn: m => showSignIn(m), toast: t => toast(t), setToken: t => { TOKEN = t; } });
async function signOut() { if (sb) await sb.auth.signOut(); else localStorage.removeItem('kinorix-dev-id'); location.reload(); }
/** A ready-made keeper name, so sign-up is pick-your-birthday and go. */
function keeperName() {
  const a = ['Swift', 'Bright', 'Bold', 'Brave', 'Quiet', 'Lucky', 'Ember', 'Storm', 'Mossy', 'Tidal', 'Clever', 'Wild'], b = ['Fox', 'Otter', 'Hawk', 'Wolf', 'Finch', 'Lynx', 'Heron', 'Badger', 'Wren', 'Hare'];
  return a[(Math.random() * a.length) | 0] + b[(Math.random() * b.length) | 0] + (10 + ((Math.random() * 90) | 0));
}
function showSetup() {
  $('game').hidden = true; const g = $('gate'); g.hidden = false;
  g.innerHTML = `<h1>Welcome, keeper</h1><p>One quick step before your egg hatches.</p>
  <form id="setup"><div class="row"><label class="note" for="kname">Keeper name (other players see it, change it any time)</label><input type="text" id="kname" maxlength="20" value="${esc(keeperName())}" placeholder="Your keeper name" required></div>
  <div class="row" style="gap:10px"><label class="note sel">Birth month<select id="bm" required><option value="">Month</option>${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select></label><label class="note sel">Birth year<select id="by" required><option value="">Year</option>${Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - i).map(y => `<option>${y}</option>`).join('')}</select></label></div>
  <label class="chk"><input type="checkbox" id="terms" required> I agree to the <a href="/terms.html" target="_blank">terms</a> and <a href="/privacy.html" target="_blank">privacy policy</a>. If I am under 18, a parent or guardian has said I can play.</label>
  <p class="note">Kinos in Kinorix can die for good from neglect, or in the opt-in weekend tournament. Kino chat is written by AI.</p>
  <div class="actions"><button class="btn">Start</button></div></form>`;
  if (localStorage.getItem('kinorix-age-no') && Date.now() - +localStorage.getItem('kinorix-age-no') < 864e5) { g.innerHTML = `<h1>Sorry</h1><p>Kinorix is for players 13 and over. Come back when you're older!</p>`; return; }
  $('setup').onsubmit = async e => {
    e.preventDefault();
    const by = +$('by').value, bm = +$('bm').value, d = new Date(), age = d.getFullYear() - by - (d.getMonth() + 1 < bm ? 1 : 0);
    if (by && bm && age < 13) { localStorage.setItem('kinorix-age-no', String(Date.now())); return showSetup(); }
    await act('setup', { by, bm, terms: $('terms').checked, name: $('kname').value, tzOff: new Date().getTimezoneOffset(), src: localStorage.getItem('kinorix-src') || 'direct' }); if (S.ageOk) start();
  };
}
async function start() {
  try { await api('state'); } catch { return; }
  if (!S.ageOk) return showSetup();
  $('gate').hidden = true; $('game').hidden = false;
  if (S.tzOff !== new Date().getTimezoneOffset()) api('act', { k: 'tz', a: { tzOff: new Date().getTimezoneOffset() } }).catch(() => {});
  $('who').textContent = `Signed in as ${S.name || 'keeper'}${sb ? '' : ' (local dev mode)'}.`;
  $('aiNote').textContent = CFG.ai ? `Replies come from Claude, using your Kino's personality, mood and memories. ${FREE_CHAT_PER_DAY} free messages a day.` : 'Kino AI is not switched on for this server yet, so your Kino uses simple lines.';
  sceneKey = ''; $('below').dataset.mode = ''; setTab(TAB); render();
  api('tourney').then(renderTourney).catch(() => {});
  loadFriends(true);
  const inv = localStorage.getItem('kinorix-friend');
  if (inv) { localStorage.removeItem('kinorix-friend'); setTab('more'); api('friends', { k: 'add', code: inv }).then(() => { renderFriends(); render(); }).catch(() => {}); }
  loadPay();
  if (!window.__loop) {
    window.__loop = 1;
    let n = 0;
    setInterval(() => {
      if (!S || $('game').hidden) return;
      const before = S.pet && S.pet.status;
      new Game(S, { now: now(), pantryTotal: PANTRY, testTools: CFG.testTools }).advance(); // display only; the server is the authority
      if (S.pet && S.pet.status !== before) sceneKey = '';
      watchLevel(); renderScreen(); renderBelow(); renderHud(); audio.watch(S, FIGHT, QUEUE); if (++n % 5 === 0) renderSide();
      if (n % 60 === 0 && !busy) api('state').then(render).catch(() => {});
      if (Date.now() > bubbleT) $('bubble')?.classList.remove('on');
      if (!document.hidden && n % (FRPING?.out && !FRPING.out.declined ? 2 : 5) === 0) pingFriends();
      if (n % 15 === 0) askForNeeds();
    }, 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) api('state').then(render).catch(() => {}); });
  }
}

/* ---------------- coin packs (real money, Stripe) ---------------- */
// The server decides everything: who may buy, a teen's monthly limit, and when coins arrive (only after Stripe confirms).
let PAY = null, PAYSEL = '', PAYBUSY = false;
const usd = c => '$' + (c / 100).toFixed(2);
async function loadPay() {
  try { PAY = await api('pay'); } catch { PAY = null; }
  const q = new URLSearchParams(location.search), back = q.get('paid');
  if (back) {
    history.replaceState(null, '', location.pathname);
    if (back === 'cancel') toast('Payment cancelled. No money was taken.');
    else {
      setTab('more');
      for (let i = 0; i < 6; i++) { // the webhook usually lands first; this double-checks with Stripe
        const d = await api('pay', { k: 'return', session: back }).catch(() => null);
        if (d?.pay?.status === 'paid') { render(); toast(`Payment done. ${d.pay.coins} coins added!`); break; }
        if (d?.pay?.status === 'expired' || d?.pay?.status === 'unknown') { toast('That checkout did not finish. No coins were added.'); break; }
        await new Promise(r => setTimeout(r, 2500));
      }
      PAY = await api('pay').catch(() => PAY);
    }
  }
  renderCoins();
}
function choosePack(id) {
  if (id === 'cancel') { PAYSEL = ''; return renderCoins(); }
  track('pack_tap', { pack: id });
  if (PAY?.teen && PAYSEL !== id) { PAYSEL = id; return renderCoins(); }
  return checkout(id, PAY?.teen ? $('parentok')?.checked === true : false);
}
async function checkout(pack, parentOk) {
  if (PAYBUSY) return; PAYBUSY = true; renderCoins();
  try { const d = await api('pay', { k: 'checkout', pack, parentOk }); if (d.url) { location.href = d.url; return; } }
  catch { /* toast shown */ } finally { PAYBUSY = false; }
  renderCoins();
}
let storeSeen = false;
function watchStore(el) { // analytics: the coin packs scrolled into view (once per visit)
  if (storeSeen || typeof IntersectionObserver === 'undefined') return; storeSeen = true;
  const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); track('store_view', {}, true); } }, { threshold: 0.4 });
  io.observe(el);
}
function renderCoins() {
  const el = $('coins'); if (!el) return;
  if (!PAY || !PAY.enabled) { el.innerHTML = '<h2>Coin packs</h2><p class="note">Coin packs for real money are coming soon.</p>'; return; }
  const left = PAY.teen ? Math.max(0, PAY.capCents - PAY.spentCents) : Infinity;
  const sel = PAYSEL && PAY.packs.find(p => p.id === PAYSEL);
  let body = '';
  if (PAY.guest) body += `<div class="tbox">You're playing as a guest. To buy coins, add your email first so your Kinos and coins are saved to an account and can never be lost.<form class="row" id="saveacct" style="margin-top:8px"><input type="email" id="saveemail" placeholder="Your email" required aria-label="Email" style="flex:1;min-height:44px;border-radius:12px;border:1px solid var(--line);padding:0 12px;background:transparent;color:inherit"><button class="btn alt">Save account</button></form></div>`;
  if (PAY.teen) body += `<p class="note">You're under 18, so a parent or guardian must approve and pay. Monthly limit ${usd(PAY.capCents)}, ${usd(left)} left this month.</p>`;
  body += `<ul class="pets">${PAY.packs.map(p => `<li><span><b>${p.coins.toLocaleString()} coins</b> · ${usd(p.cents)}<br><small>${esc(p.name)}</small></span><button class="btn" data-pack="${p.id}" ${PAY.guest || PAYBUSY || p.cents > left ? 'disabled' : ''}>Buy</button></li>`).join('')}</ul>`;
  if (sel) body += `<div class="tbox warn"><b>Parent or guardian: ${sel.coins.toLocaleString()} coins for ${usd(sel.cents)}</b><p class="note">Kinorix coins are used inside the game only. They have no cash value. There are no random prize boxes.</p><label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0"><input type="checkbox" id="parentok"> <span>I am this player's parent or guardian and I approve this purchase.</span></label><div class="actions"><button class="btn" data-pack="${sel.id}" ${PAYBUSY ? 'disabled' : ''}>Continue to payment</button><button class="btn alt" data-pack="cancel">Cancel</button></div></div>`;
  body += `<p class="note">Secure payment by Stripe. Coins arrive right after payment.${PAY.testMode ? ' <b>Test mode:</b> use card 4242 4242 4242 4242, any future date, any CVC. No real money moves.' : ''}</p>`;
  el.innerHTML = `<h2>Coin packs</h2>${body}`;
  watchStore(el);
  const f = $('saveacct');
  if (f) f.onsubmit = async e => {
    e.preventDefault(); if (!sb) return;
    // Turns this guest account into an email account with the same Kinos (Supabase sends a confirm link).
    const { error } = await sb.auth.updateUser({ email: $('saveemail').value }, { emailRedirectTo: location.origin });
    toast(error ? error.message : 'Check your email and tap the link to finish saving your account.');
  };
}

/* ---------------- fights ---------------- */
// The server sends the same fight view whether the rival is a live keeper or an AI one.
let TAB = localStorage.getItem('kinorix-tab') || 'home';
let FIGHT = null, QUEUE = null, TOUR = null, TENTER = false, TLAST = 0;
const FT = { id: null, shownTurn: 0, waitUntil: 0, revealUntil: 0, reveal: null, prev: null, deadline: 0, start: 0, oppLockAt: null, locked: null, lastPoll: 0, polling: false };
const MOVE_TIP = { finish: 'Unstoppable: can\'t be dodged, pierces guard.', quick: 'Fast light hit. Interrupts Heavy, catches Dodge. Blocked by Guard, baited by Feint.', heavy: 'Big hit. Smashes Guard, outweighs Feint. Interrupted by Quick, dodged by Dodge.', feint: 'Breaks Guard, baits Quick into missing. Loses to Heavy and Dodge.', guard: 'Blocks Quick, +1 energy, wins the stand-off with Dodge. Smashed by Heavy, broken by Feint.', dodge: 'Slips Heavy and Feint. Caught by Quick. Not twice in a row.' }
/** Clash (Karl's pick, after the cartoon cloud was too cartoony): on a turn where someone attacks, both Kinos vanish into one elemental VFX clash
 *  for CLOUD_S seconds, then it clears to the result. Finishers skip it so they keep their hero moment. */
const CLOUD_S = 1.1;
const cloudOf = L => !!L && (ATTACKS.includes(L.mine) || ATTACKS.includes(L.theirs)) && L.mine !== 'finish' && L.theirs !== 'finish' && !matchMedia('(prefers-reduced-motion: reduce)').matches ? CLOUD_S : 0;
function setFight(v) {
  audio.fight(v, v?.last?.revealIn || 0, cloudOf(v?.last) * 1000);
  if (!v) { FIGHT = null; FT.id = null; FT.locked = null; return; }
  const t = Date.now();
  if (v.id !== FT.id) { if (!v.over) setTab('home'); FT.id = v.id; FT.shownTurn = v.last?.turn || 0; FT.waitUntil = FT.revealUntil = 0; FT.reveal = v.last; FT.prev = null; FT.locked = null; }
  if (v.last && v.last.turn > FT.shownTurn) {
    FT.prev = FIGHT ? { me: FIGHT.me.hp, opp: FIGHT.opp.hp, meEn: FIGHT.me.en, oppEn: FIGHT.opp.en } : null;
    FT.shownTurn = v.last.turn; FT.reveal = v.last; FT.waitUntil = t + (v.last.revealIn || 0); FT.revealUntil = FT.waitUntil + 2600 + cloudOf(v.last) * 1000; FT.locked = null;
  }
  FT.deadline = t + (v.endsIn || 0) + (v.startsIn || 0) * 0; FT.start = t + (v.startsIn || 0);
  FT.oppLockAt = v.oppLockIn != null ? t + v.oppLockIn : null;
  if (v.meLocked && !FT.locked) FT.locked = { turn: v.turn, m: '?' };
  warmClash(v.me?.sp, v.opp?.sp);
  FIGHT = v;
}
const phase = () => { const t = Date.now(); if (!FIGHT) return 'none'; if (t < FT.waitUntil) return 'wait'; if (t < FT.revealUntil) return 'reveal'; if (FIGHT.over) return 'over'; if (FT.locked) return 'wait'; return 'pick'; };
const shownHp = side => (Date.now() < FT.waitUntil && FT.prev ? FT.prev[side] : FIGHT[side].hp);
const oppLocked = () => FIGHT && (FIGHT.oppLocked || (FT.oppLockAt != null && Date.now() >= FT.oppLockAt));
async function fightPost(k, a = {}) {
  try { await api('fight', { k, ...a }); } catch { /* toast shown */ }
  render();
}
async function lockMove(m) {
  if (!FIGHT || phase() !== 'pick') return;
  FT.locked = { turn: FIGHT.turn, m }; audio.lock(); renderBelow();
  await fightPost('move', { m });
}
async function fightPoll() {
  if (FT.polling) return; FT.polling = true; FT.lastPoll = Date.now();
  try { await api('fight'); } catch { /* ignore */ } finally { FT.polling = false; }
  render();
}
// Fast loop for the turn timer, lock badges and polling.
setInterval(() => {
  if (!S || $('game').hidden) return;
  const t = Date.now();
  if (TOUR !== undefined) {
    const mn = TOUR?.mine, hot = mn && (mn.st === 'live' || (t + SKEW > mn.opensAt - 60000 && t + SKEW < mn.closesAt));
    if (t - TLAST > (hot ? 3000 : 60000)) { TLAST = t; api('tourney').then(() => { renderTourney(); if (TOUR?.mine?.st === 'live' && !FIGHT) fightPoll(); }).catch(() => {}); }
  }
  if (QUEUE) { if (t - FT.lastPoll > 1000) fightPoll(); renderBelow(); return; }
  if (!FIGHT) return;
  const ph = phase();
  const live = FIGHT.oppLockIn == null;
  if (!FIGHT.over || FIGHT.over === 'pending') {
    if (live && t - FT.lastPoll > 1200 && ph !== 'reveal') fightPoll();
    else if (!live && t > FT.deadline + 3500 && t - FT.lastPoll > 3000) fightPoll();
  }
  const bar = $('ftimer');
  if (bar) { const left = Math.max(0, FT.deadline - t); bar.style.width = (left / 15000) * 100 + '%'; bar.style.background = left < 5000 ? '#e5484d' : 'var(--sun)'; const n = $('fsecs'); if (n) n.textContent = Math.ceil(left / 1000) + 's'; if (ph === 'pick' && Date.now() >= FT.start) audio.tick(Math.ceil(left / 1000)); }
  const ol = $('fopp'); if (ol) ol.textContent = ol.classList.contains('fopp') ? (oppLocked() ? 'Rival ✔' : 'Rival …') : oppLocked() ? 'Rival locked in' : 'Rival is choosing…';
  renderScreen(); renderBelow();
}, 250);

/* ---------------- rendering (ported from the prototype) ---------------- */
const B = () => FIGHT;
const PC = () => (S.pet ? S.pet.chat || [] : []);
const gst = p => ({ mood: p.mood, energy: p.koUntil > now() ? 0 : p.energy, clean: p.clean, health: p.health, g: expr(p.genes, p.lvl), wounds: p.wounds, scars: (p.wins || 0) >= 5 ? Math.min(4, 1 + Math.floor((p.wins + (p.losses || 0)) / 20)) : 0 });
let bubbleEm = '';
function say(t, ms = 4000, em = '') { bubbleTxt = t; bubbleEm = em; bubbleT = Date.now() + ms; const b = $('bubble'); if (b) { b.innerHTML = bubbleHtml(t, S && S.pet, em); if (b.querySelector('.kb-babble') && !localStorage.getItem('kinorix-babble-tip')) { localStorage.setItem('kinorix-babble-tip', '1'); setTimeout(() => toast(`${S.pet.name} speaks in Kino sounds for now. Grow your bond and you'll start to understand its words.`), 1200); } b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); } }

function renderScreen() {
  const p = S.pet, el = $('screen'), b = B(); let key, html;
  if (!p) { const n = HATCH ? HATCH.n : -1, tint = EGG_TINT[pickSp] || EGG_TINT.ember; key = 'egg' + n + pickSp; html = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" class="eggscene${n >= 0 ? ' cracking' : ''}" data-hatchtap="1">${backdrop()}<ellipse cx="200" cy="232" rx="44" ry="8" fill="#000" opacity=".16"/><radialGradient id="eglow"><stop offset="0" stop-color="${tint}" stop-opacity=".55"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/></radialGradient><circle cx="200" cy="180" r="${n >= 0 ? 70 + n * 22 : 64}" fill="url(#eglow)"/><g class="${n >= 0 ? `eggshake s${n}` : 'bob'}"><path d="M200 120C232 120 246 170 246 196C246 222 226 234 200 234S154 222 154 196C154 170 168 120 200 120Z" fill="#fff6e6" stroke="#36194a" stroke-width="3"/><path d="M166 182l14-10 12 10 12-10 12 10 12-10 14 10" stroke="#ffc83d" stroke-width="6" fill="none" stroke-linejoin="round"/><circle cx="184" cy="208" r="6" fill="#ff8fb1"/><circle cx="216" cy="150" r="5" fill="#6dbb5a"/>${n >= 1 ? '<path d="M200 122l-6 16 9 8-7 14" stroke="#36194a" stroke-width="3" fill="none" stroke-linejoin="round"/>' : ''}${n >= 2 ? '<path d="M160 190l14 4 6-9 10 7 9-5" stroke="#36194a" stroke-width="3" fill="none" stroke-linejoin="round"/><path d="M236 166l-10 6 4 10-8 6" stroke="#36194a" stroke-width="3" fill="none" stroke-linejoin="round"/>' : ''}</g></svg><div class="hud"><span class="tag">${n >= 0 ? `Tap the egg! ${3 - n}` : 'Pick a Kino, then hatch'}</span></div>`; }
  else if (b) {
    const o = b.opp, ph = phase(), mh = shownHp('me'), oh = shownHp('opp'), done = b.over && ph === 'over';
    key = ['b', b.id, ph, mh, oh, b.over, b.me.burn, b.opp.burn, b.me.poison, b.opp.poison, b.me.root, b.opp.root, b.me.stagger, b.opp.stagger, b.me.en, o.en, b.me.focus, o.focus].join();
    const fx = c => [c.burn && 'Burned', c.poison && 'Poison x' + c.poison, c.root && 'Rooted', c.stagger && 'Staggered', c.stun && 'Stunned', c.wounds && c.wounds + ' wound' + (c.wounds > 1 ? 's' : '')].filter(Boolean).join(' · ');
        const meDown = done && b.over === 'lose', opDown = done && b.over === 'win';
    const rf = ph === 'reveal' ? revealFx(b, p) : { me: '', op: '', layer: '', fxMe: [], fxOp: [] };
    // rim telegraphs on the 3D Kinos: gold pulse when a finisher is ready, red flare in sudden heat
    const heat = !b.over && (b.me.turns || 0) + 1 >= 6 ? ' red' : '';
    const glowMe = ((b.me.focus || 0) >= 3 && !b.over ? 'gold' : '') + heat, glowOp = ((o.focus || 0) >= 3 && !b.over ? 'gold' : '') + heat;
    const prevHp = side => (ph === 'reveal' && FT.prev ? FT.prev[side] : null);
    // the HP number flips to the new value when the hit lands, so the cloud doesn't spoil the result
    const hpNum = (side, v, delay) => { const pv = prevHp(side); return pv != null && pv !== v ? `<span class="hpn"><s style="animation-delay:${delay}s">${pv}</s><b style="animation-delay:${delay}s">${v}</b></span>` : v; };
    const drain = (side, max, delay) => { const pv = prevHp(side); return pv != null && pv !== (side === 'me' ? mh : oh) ? `;--from:${(pv / max) * 100}%;animation:drain .5s ease-out ${delay}s backwards` : ''; };
    html = `<div class="duel"><i class="kstage"></i>${kinoMedia(p, { cls: `duel-me${meDown ? ' down' : ''}${rf.me}`, style: rf.tMe ? `--hit:${rf.tMe}s` : '', clip: !meDown && rf.me.includes('lunge') ? 'attack' : 'idle', fallback: fightPhoto(p.sp, p.stage), k3d: { fx: rf.fxMe, glow: glowMe } })}${kinoMedia(o, { cls: `duel-op${opDown ? ' down' : ''}${rf.op}`, style: rf.tOp ? `--hit:${rf.tOp}s` : '', clip: !opDown && rf.op.includes('lunge') ? 'attack' : 'idle', fallback: fightPhoto(o.sp, o.stage), k3d: { fx: rf.fxOp, glow: glowOp } })}${rf.layer}</div><div class="hp"><div>${esc(p.name)} · ${EL[p.sp]} · ${hpNum('me', mh, rf.tMe ?? 1.45)}/${b.me.max}<i><b style="width:${(mh / b.me.max) * 100}%${drain('me', b.me.max, rf.tMe ?? 1.45)}"></b></i>${fightGauges(b.me, 'var(--sun)')}<small>${fx(b.me)}</small></div><div>${b.keeper ? `<span class="keeper">${esc(b.keeper.name)} · ${b.keeper.record.w}–${b.keeper.record.l}</span><br>` : ''}${esc(o.name)} · ${EL[o.sp]} · Lv ${o.lvl}<i><b style="width:${(oh / o.max) * 100}%;background:#e5484d${drain('opp', o.max, rf.tOp ?? 0.75)}"></b></i>${fightGauges(o, '#e5484d', true)}<small>${fx(o)}</small></div></div>`;
  } else if (['dead', 'lost', 'legend'].includes(p.status)) {
    key = 'dead' + p.status;
    html = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice">${backdrop()}${p.status !== 'lost' ? `<ellipse cx="200" cy="232" rx="60" ry="9" fill="#000" opacity=".2"/><path d="M160 232V150C160 118 240 118 240 150V232Z" fill="${p.status === 'legend' ? '#f2c94c' : '#b7aebf'}" stroke="#4a3f52" stroke-width="3"/><path d="M168 228V152C168 128 192 124 200 124" stroke="#fff" stroke-width="4" opacity=".4" fill="none"/><text x="200" y="168" text-anchor="middle" font-family="Oxanium,sans-serif" font-size="20" fill="#36194a">${esc(p.name)}</text><text x="200" y="192" text-anchor="middle" font-family="Nunito,sans-serif" font-size="13" fill="#36194a">Lv ${p.lvl} · ${esc(speciesName(p))}</text><circle cx="170" cy="230" r="6" fill="#ff8fb1"/><circle cx="182" cy="232" r="5" fill="#ffc83d"/>` : `<path d="M150 232l50-40 50 40" stroke="#8a6a4a" stroke-width="6" fill="none"/><text x="200" y="180" text-anchor="middle" font-family="Oxanium,sans-serif" font-size="18" fill="#36194a">${esc(p.name)} is gone</text>`}</svg>`;
  } else if (p.status === 'gone') {
    key = 'gone';
    html = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice">${backdrop()}<path d="M120 232C150 226 170 236 200 230S260 224 290 232" stroke="#6b4a2b" stroke-width="4" stroke-dasharray="4 10" fill="none"/><rect x="150" y="150" width="100" height="56" rx="8" fill="#fff6e6" stroke="#36194a" stroke-width="3"/><text x="200" y="176" text-anchor="middle" font-family="Oxanium,sans-serif" font-size="16" fill="#36194a">${esc(p.name)} ran away</text><text x="200" y="196" text-anchor="middle" font-family="Nunito,sans-serif" font-size="12" fill="#36194a">Search before the trail goes cold</text></svg>`;
  } else {
    const st = gst(p), h = new Date().getHours();
    key = [p.id, inDen(S, now()), p.lvl, p.sp, p.stage, p.branch, p.mood > 65 ? 2 : p.mood < 30 ? 0 : 1, p.mood > 45, p.energy < 8, p.clean < 30, p.health < 40, p.wounds, h < 6 || h >= 20].join();
    const night = h < 6 || h >= 20, den = inDen(S, now()), asleep = den || (!st.dead && st.energy <= 0), f = stateFilter(st);
    html = `<div class="stage">${kinoMedia(p, { cls: 'stage-kino', alt: esc(p.name), style: f ? `filter:${f}` : '' })}<img class="stage-bowl" src="/art/props/bowl-${p.hunger > 40 ? 'full' : 'empty'}.webp" alt="">${night ? '<i class="stage-night"></i>' : ''}${asleep ? '<b class="stage-z">z<span>Z</span></b>' : ''}${den ? '<b class="stage-tag">😴 In the den</b>' : p.wounds ? '<b class="stage-tag">🩹 Wounded</b>' : st.clean < 30 ? '<b class="stage-tag">Needs a bath</b>' : ''}</div><span class="zoomhint">Tap to look closer</span><div class="hud"><span class="tag">${esc(p.name)} · ${esc(speciesName(p))}</span><span class="tag">Lv ${p.lvl}</span></div>`;
    if (false) html = `<svg viewBox="0 -70 400 330" preserveAspectRatio="xMidYMax slice">${backdrop(S.region)}<g transform="translate(300 204)"><ellipse cx="22" cy="24" rx="26" ry="5" fill="#000" opacity=".15"/><path d="M0 8h44l-6 16H6Z" fill="#e5484d"/><ellipse cx="22" cy="8" rx="22" ry="5" fill="#c23a3f"/><ellipse cx="22" cy="7" rx="16" ry="3" fill="${p.hunger > 40 ? '#c98a4a' : '#7a3030'}"/></g><g transform="translate(80 -8) scale(1.2)"><g class="bob">${petSvg(p.sp, p.stage, p.branch, st)}</g></g></svg><span class="zoomhint">Tap to look closer</span><div class="hud"><span class="tag">${esc(p.name)} · ${esc(speciesName(p))}</span><span class="tag">Lv ${p.lvl}</span></div>`;
  }
  el.classList.toggle('home', !!(p && !b && p.status === 'alive')); el.classList.toggle('fight', !!b);
  // Mood of the arena: the tournament is darker with a spotlight, sudden heat glows red, and a fallen Kino drains the color.
  el.classList.toggle('tourney', !!b && b.kind === 'tourney'); el.classList.toggle('heat', !!b && !b.over && (b.turn || 0) >= 6);
  el.classList.toggle('fallen', !!b && b.over === 'dead');
  if (key !== sceneKey) { sceneKey = key; const keep = grab3D(el); el.innerHTML = html + '<div class="bubble" id="bubble"></div>'; reuse3D(keep, el); upgrade3D(el); if (Date.now() < bubbleT) { $('bubble').classList.add('on'); $('bubble').innerHTML = bubbleHtml(bubbleTxt, S && S.pet, bubbleEm); } showLvlUp(); }
}

const ICONS = [
  ['data-ui="feed"', '', 'Feed', 'feed'],
  ['data-act="water"', 'waterb', 'Water', 'water'],
  ['data-act="play"', '', 'Play', 'play'],
  ['data-act="clean"', '', 'Clean', 'clean'],
  ['data-ui="train"', 'trainb', 'Train', 'train'],
  ['data-act="spar"', 'sparb', 'Spar', 'spar'],
  ['data-ui="forage"', 'forageb', 'Forage', 'forage'],
  ['data-fight="queue"', 'rankedb', 'Ranked', 'ranked', 'risk'],
];
function renderBelow() {
  const p = S.pet, el = $('below'), b = B();
  const mode = !p ? (HATCH ? 'cracking' : 'hatch') : b ? ['battle', b.id, b.turn, phase(), b.over, FT.locked ? 1 : 0].join() : QUEUE ? 'queue' + Math.floor((QUEUE.since + Date.now() - FT.lastPoll) / 1000) : p.status === 'gone' ? 'gone' + p.searches : p.status !== 'alive' ? 'over' + S.roster.length : REGPICK ? 'reg' + plevel(S) + '-' + (p.energy >= 15) : BREED ? 'breed' + S.coins + (S.offers?.at || '') : FOOD ? 'food' + FOODS.map(f => S.inv[f]).join() : TRAIN ? 'train' + (p.energy >= 25) + total(p) : 'alive';
  const fresh = el.dataset.mode !== mode; el.dataset.mode = mode;
  if (mode === 'hatch') { if (fresh) el.innerHTML = `<div class="hatch"><div class="picks">${Object.keys(SP).map(k => `<button class="pick" data-pick="${k}" aria-pressed="${k === pickSp}"><svg viewBox="0 10 200 185">${petSvg(k, 0, null, { mood: 70, energy: 80, clean: 100, health: 100 })}</svg><b>${SP[k].n}</b><small>${EL[k]} · ${ROLE[k].n} · ${POW[k + ':base'][0]}</small><small>${SP[k].blurb}</small></button>`).join('')}</div><div class="row"><input id="petname" maxlength="20" placeholder="Name your Kino" aria-label="Kino name"><button class="btn" data-act="hatch">Hatch</button></div></div>`; return; }
  if (mode === 'cracking') { if (fresh) el.innerHTML = `<div class="confirm crackhint"><h3>Your egg is hatching</h3><p>Tap the egg to help it crack open.</p></div>`; return; }
  if (!fresh && mode !== 'alive') return;
  if (TRAIN && !b && p.status === 'alive') { const st = statsOf(p), full = total(p) >= budget(p), ok = p.energy >= 25; el.innerHTML = `<div class="confirm trainpick"><h3>Train ${esc(p.name)}</h3><p>Pick a mini game. Pass it to grow a stat, get 3 stars for double. Costs 25 energy (only ${TRAIN_FAIL_EN} if you miss). Stat points ${shown(total(p))} of ${budget(p)}${full ? '. <b>Full: level up to grow more.</b>' : '.'}</p><div class="drills">${(['off', 'def', 'agi']).map(k => { const I = drills.DRILL_INFO[k]; return `<button class="drillcard" data-drill="${k}" ${ok ? '' : 'disabled'}>${ic(I.icon)}<b>${I.name}</b><small>${I.how}</small><span class="dstat">${STAT_NAME[k]} ${shown(st[k])}</span></button>`; }).join('')}</div>${ok ? '' : `<p class="note"><b>${esc(p.name)} needs 25 energy.</b> Let it rest or give it an energy drink.</p>`}<div class="actions"><button class="btn alt" data-ui="back">Back</button></div><p class="note">Focus grows from playing, favorite foods and talking with ${esc(p.name)}. Fights grow stats too: clean hits build Offense, blocks build Defense, dodges build Agility.</p></div>`; return; }
  if (FOOD && !b && p.status === 'alive') { const k = p.known || {}; el.innerHTML = `<div class="confirm"><h3>What should ${esc(p.name)} eat?</h3><p>Every Kino has a favorite and a food it hates. Find out by watching how it reacts.</p><div class="actions">${FOODS.map(f => `<button class="btn" data-food="${f}" ${S.inv[f] > 0 ? '' : 'disabled'}>${f} (${S.inv[f] || 0})${k.fav && f === p.fav ? ' (loves)' : k.hate && f === p.hate ? ' (hates)' : ''}</button>`).join('')}<button class="btn alt" data-ui="back">Back</button></div></div>`; return; }
  if (REGPICK && !b && p.status === 'alive') { el.innerHTML = `<div class="confirm"><h3>Where should ${esc(p.name)} forage?</h3><p>Costs 15 energy. Kinos find more and fight 15% harder on their home ground. Wild Kinos may jump out. Everything you find also fills the community pantry.</p><div class="mates">${Object.entries(REG).map(([k, R]) => { const lock = plevel(S) < R.lvl, home = R.home === p.sp; return `<div class="mate"><div><b>${R.n}</b> · home of ${EL[R.home]} pets${home ? ' · <b>home ground</b>' : ''}<br><small>${R.d} Wild fight chance ${Math.round(R.risk * 100)}%.${lock ? ` Opens at keeper level ${R.lvl}.` : ''}</small></div><button class="btn" data-region="${k}" ${lock || p.energy < 15 ? 'disabled' : ''}>${lock ? 'Locked' : 'Go'}</button></div>`; }).join('')}</div><div class="actions"><button class="btn alt" data-ui="back">Back</button></div></div>`; return; }
  if (QUEUE && !b) { const sec = Math.floor(QUEUE.since / 1000) + Math.floor((Date.now() - FT.lastPoll) / 1000); el.innerHTML = `<div class="confirm"><h3>Looking for an opponent…</h3><p>Matching ${esc(p.name)} with a keeper near level ${p.lvl}. ${sec}s</p><div class="actions"><button class="btn alt" data-fight="cancel">Cancel</button></div></div>`; return; }
  if (BREED && !b && p.status === 'alive') {
    const L = S.offers && S.offers.petId === p.id ? S.offers.list : [];
    el.innerHTML = `<div class="confirm"><h3>Choose a partner</h3><p>You keep the egg. Another keeper's champion costs ${STUD_FEE} coins (you have ${S.coins}), and its keeper earns ${STUD_REWARD}. Your Kinos breed for free. Both parents rest for a day afterwards.</p><div class="mates">${L.map((m, i) => `<div class="mate"><svg viewBox="0 10 200 185">${petSvg(m.sp, m.stage, m.branch, { mood: 70, energy: 80, clean: 100, health: 100, g: expr(m.genes, m.lvl) })}</svg><div><b>${esc(m.name)}</b>, ${esc(speciesName(m))} Lv ${m.lvl}<br><small>${m.own ? 'Your Kino · free' : `${esc(m.owner)}${m.npc ? '' : "'s champion"} · ${STUD_FEE} coins`}</small></div><button class="btn" data-breed="${i}" ${!m.own && S.coins < STUD_FEE ? 'disabled' : ''}>Breed</button></div>`).join('') || '<p>No partners found.</p>'}</div><div class="actions"><button class="btn alt" data-ui="back">Back</button></div></div>`;
    return;
  }
  if (b) { el.innerHTML = fightPanel(b, p); return; }
  if (p.status === 'gone') { el.innerHTML = `<div class="actions"><button class="btn" data-act="search">Search for ${esc(p.name)} (${3 - p.searches} tries left)</button></div>`; return; }
  if (p.status !== 'alive') { const nx = S.roster.find(x => x.status !== 'dead'); el.innerHTML = `<div class="actions"><button class="btn" data-act="again">${nx ? 'Go to ' + esc(nx.name) : 'Hatch a new egg'}</button></div>`; return; }
  const m = [['Hunger', 'hunger', '#ffc83d'], ['Thirst', 'thirst', '#7fd0ff'], ['Mood', 'mood', '#ff8fb1'], ['Energy', 'energy', '#b9a4ff'], ['Health', 'health', '#6dbb5a'], ['Clean', 'clean', '#d9c6ea']];
  if (fresh) el.innerHTML = `<div class="fsteps" id="fsteps" hidden></div><div class="xprow"><span id="xpl"></span><div class="bar"><b id="xpb"></b></div><span id="xpv"></span></div><div class="strow" id="strow"></div><div class="meters" id="meters">${m.map(([n, k, c]) => `<span>${n}</span><div class="bar"><b id="m-${k}" style="background:${c}"></b></div><span id="v-${k}"></span>`).join('')}</div><div class="icons" id="acts">${ICONS.map(([attr, id, label, svg, cls]) => `<button class="ibtn${cls ? ' ' + cls : ''}" ${attr} ${id ? `id="${id}"` : ''} aria-label="${label}"><span class="ic">${ic(svg)}${id === 'waterb' ? '<i id="watern"></i>' : ''}</span><small>${label}</small></button>`).join('')}</div><div class="actions" id="acts2"><button class="btn alt" id="wakeb" data-act="wake" hidden></button><button class="btn alt" id="rationb" data-act="ration" hidden>Free emergency ration</button><button class="btn alt" id="denb"></button><button class="btn alt" id="breedb" data-act="breedopen"></button><button class="btn alt" id="studb" data-act="stud" hidden></button><button class="btn" id="honorb" data-act="honor" hidden>Honor as a legend</button></div><p class="stat" id="stat"></p>`;
  for (const [, k, c] of m) { const v = Math.round(p[k]); $('m-' + k).style.width = v + '%'; $('m-' + k).style.background = v < 20 ? '#e5484d' : c; $('v-' + k).textContent = v; }
  $('watern').textContent = S.inv.Water || 0;
  const top = p.lvl >= MAX_LVL, capped = !top && p.lvl >= SPAR_CAP;
  $('strow').innerHTML = statRow(p);
  $('xpl').textContent = 'Lv ' + p.lvl; $('xpb').style.width = (top ? 100 : Math.min(100, (p.xp / need(p.lvl)) * 100)) + '%';
  $('xpv').textContent = top ? 'Max' : `${p.xp}/${need(p.lvl)} XP${capped ? ' · ranked only' : ''}`;
  const ko = p.koUntil > now(), koLeft = Math.max(0, (p.koUntil || 0) - now());
  for (const id of ['sparb', 'forageb', 'rankedb', 'trainb']) $(id).disabled = ko || p.rest > 0;
  $('wakeb').hidden = !ko; if (ko) $('wakeb').textContent = `Wake now (${wakeCost(p, now())} coins)`;
  $('honorb').hidden = p.lvl < 50;
  const den = inDen(S, now()), denWait = !den && S.denNext > now();
  $('denb').dataset.act = den ? 'denoff' : 'den'; $('denb').disabled = denWait;
  $('denb').textContent = den ? `Wake from the den (asleep until ${new Date(S.den.until).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })})` : denWait ? `Den opens again in ${Math.ceil((S.denNext - now()) / 3600e3)}h` : 'Going away? Den: pause needs for 48h';
  $('rationb').hidden = den || (p.hunger >= RATION_TO && p.thirst >= RATION_TO) || (S.rationAt && now() < S.rationAt + RATION_MS);
  for (const id of ['sparb', 'forageb', 'rankedb', 'trainb']) if (den) $(id).disabled = true;
  $('breedb').textContent = p.lvl >= BREED_LVL ? (p.rest > 0 ? `Resting ${Math.ceil(p.rest / 60)}h` : 'Breed') : 'Breed: unlocks at Lv 20'; $('breedb').disabled = p.lvl < BREED_LVL || p.rest > 0; $('breedb').hidden = p.lvl < BREED_LVL;
  $('studb').hidden = p.lvl < BREED_LVL; $('studb').textContent = p.stud ? 'Open to other keepers: on' : 'Open to other keepers: off'; $('studb').dataset.on = p.stud ? '0' : '1';
  renderFirst(p);
  $('stat').textContent = [heartLine(p), 'Next: ' + nextMilestone(p).replace(': ', ', '), `Gen ${p.gen || 1} of the ${p.line || p.name} line`, p.wounds ? `${p.wounds} wound${p.wounds > 1 ? 's' : ''}` : '', p.rest > 0 ? `resting ${Math.ceil(p.rest / 60)}h` : '', ko ? `knocked out, wakes in ${Math.floor(Math.ceil(koLeft / 6e4) / 60)}h ${Math.ceil(koLeft / 6e4) % 60}m` : '', p.ancestor ? `spirit of ${p.ancestor}` : ''].filter(Boolean).join(' · ');
}

/** Energy and finisher charge, shown inside each fighter's health card on the fight screen. */
function fightGauges(c, col, rival = false) {
  const en = Math.max(0, Math.min(10, c.en || 0)), fo = c.focus || 0;
  return `<span class="gauge"><span class="g-en" title="${rival ? 'Rival energy' : 'Energy'}: ${en} of 10. Moves cost energy; +2 every turn.">⚡<i><u style="width:${en * 10}%;background:${col}"></u></i><em>${en}</em></span><span class="g-fo${rival ? ' rival' : ''}" title="${rival ? "Rival's finisher: at 3 it can unleash it." : 'Finisher: win 3 turns to unlock it.'}">🔥${[0, 1, 2].map(i => `<i class="${i < fo ? 'on' : ''}"></i>`).join('')}</span></span>`;
}
function fightPanel(b, p) {
  const ph = phase(), R = FT.reveal, o = b.opp;
  const turn = `<b>Turn ${Math.min(b.turn, b.maxTurns || 12)} of ${b.maxTurns || 12}</b>`;
  const tag = b.kind === 'tourney' ? '<span class="deathtag">Death match</span> ' : b.kind === 'friend' ? '<span class="friendtag">Friendly</span> ' : '';
  // One bold clue per turn instead of paragraphs: the most useful thing to look at right now.
  const big = b.kind === 'ranked' || b.kind === 'tourney';
  const read = `${b.tell && ph !== 'reveal' ? `<p class="ftell"><b>Tell</b> ${esc(o.name)} ${esc(TELL_TEXT[b.tell] || '')}</p>` : ''}<p class="ftip">${fightTip(b)}</p>${b.turn <= 1 ? (big ? taleOfTape(b) : '') + fightRibbons(b.me, o) : ''}`;
  const rv = R && (ph === 'reveal' || ph === 'over') ? `<div class="reveal">${R.log.slice(0, 4).map(l => `<p>${esc(l)}</p>`).join('')}</div>` : '';
  if (ph === 'over') return `${rv}<div class="confirm"><h3>${b.over === 'win' ? `${esc(p.name)} wins!` : b.over === 'dead' ? `${esc(b.me.name)} has fallen` : b.soft ? `${esc(b.me.name)} is worn out` : `${esc(b.me.name)} is knocked out`}</h3>${rewardChips(b)}<p>${esc(b.result || '')}</p><div class="actions"><button class="btn" data-act="home">Back to the meadow</button></div></div>`;
  if (ph === 'reveal') return `<p class="note fline">${tag}${turn}</p>${rv}`;
  if (ph === 'wait') return `<p class="note fline">${tag}${turn}</p><div class="confirm"><h3>Locked in${FT.locked && FT.locked.m !== '?' ? ': ' + esc(moveLabel(b.me, FT.locked.m)) : ''}</h3><p id="fopp">${oppLocked() ? 'Rival locked in' : 'Rival is choosing…'}</p></div>`;
  const started = Date.now() >= FT.start;
  // Glow the moves that beat what the rival's body language suggests (or its last move if there's no tell).
  const hint = b.tell ? TELL_MOVES[b.tell] || [] : [o.hist?.[o.hist.length - 1]];
  return `<div class="fturn">${tag}${turn}<div class="ftimer"><b id="ftimer"></b></div><span id="fsecs"></span><span id="fopp" class="fopp">${oppLocked() ? 'Rival ✔' : 'Rival …'}</span></div>${read}<div class="moves">${b.moves.filter(x => x.m !== 'finish' || !x.why).map(x => { const tip = MOVE_TIP[x.m] || (x.m === 'elder' ? ELD[p.sp][1] : x.m === 'finish' ? 'Unstoppable: can\'t be dodged, pierces guard.' : POW[powKey(p)]?.[1] || ''), wait = x.why && /Ready in (\d+)/.exec(x.why)?.[1]; return `<button class="move${x.m === 'finish' ? ' finish' : ''}${!x.why && MOVE_BEATS[x.m]?.some(t => hint.includes(t)) ? ' good' : ''}${!x.why && x.combo ? ' combo' : ''}" data-move="${x.m}" ${x.why || !started ? 'disabled' : ''} title="${esc(`${x.name}: ${tip}${x.cost ? ` (${x.cost} energy)` : ''}${x.why ? ' · ' + x.why : ''}`)}" aria-label="${esc(`${x.name}, ${x.cost ? x.cost + ' energy' : 'free'}${x.why ? ', ' + x.why : ''}`)}"><span class="mi" aria-hidden="true">${MOVE_ICON[x.m] || '✨'}</span><span class="mn">${esc(x.name)}</span>${!x.why && x.combo ? `<i class="mk">Combo</i>` : ''}${x.cost ? `<i class="mc">${x.cost}</i>` : ''}${wait ? `<i class="mw">${wait}</i>` : ''}</button>`; }).join('')}</div><div class="frow"><details class="fhelp"><summary>How moves work</summary><p>Every move beats two and loses to two. ⚡ beats 💥 and 💨 · 💥 beats 🛡️ and 🌀 · 🛡️ beats ⚡ and 💨 · 🌀 beats 🛡️ and ⚡ · 💨 beats 💥 and 🌀.</p><p>Watch the rival's body language: it usually shows what's coming, but sly rivals bluff. Glowing moves beat what it's showing.</p><p>Combos: ${Object.values(COMBOS).map(c => `${c.tip} = ${c.name}`).join(' · ')}. The rival can see you set one up.</p><p>Win 3 turns to unlock a 🔥 finisher.</p></details><button class="giveup" data-fight="forfeit">Give up</button></div>`;
}
/** Before a ranked or tournament fight: both Kinos' records side by side, like a boxing weigh-in. */
function taleOfTape(b) {
  const A = b.me.tape, B = b.opp.tape;
  if (!A && !B) return '';
  const row = (label, a, c, better) => `<div><b class="${better === 1 ? 'up' : ''}">${a}</b><span>${label}</span><b class="${better === -1 ? 'up' : ''}">${c}</b></div>`;
  const cmp = (x, y, lowWins = false) => x === y || x == null || y == null ? 0 : (lowWins ? x < y : x > y) ? 1 : -1;
  const v = (t, k) => t ? t[k] : null, show = (t, k) => t ? t[k] : '–';
  return `<div class="tape"><div class="tape-h"><b>${esc(b.me.name)}</b><span>Tale of the tape</span><b>${esc(b.opp.name)}</b></div>${[
    row('Record', A ? `${A.w}–${A.l}` : 'New', B ? `${B.w}–${B.l}` : 'New', 0),
    row('Knockouts', show(A, 'kos'), show(B, 'kos'), cmp(v(A, 'kos'), v(B, 'kos'))),
    row('Avg turns', show(A, 'avg'), show(B, 'avg'), cmp(v(A, 'avg'), v(B, 'avg'), true)),
    (v(A, 'slays') || v(B, 'slays') || v(A, 'titles') || v(B, 'titles')) ? row('Titles · slain', `${show(A, 'titles')} · ${show(A, 'slays')}`, `${show(B, 'titles')} · ${show(B, 'slays')}`, 0) : '',
  ].join('')}</div>`;
}
/** One short clue for this turn, the most useful first, so the keeper always knows what to look at. */
function fightTip(b) {
  const me = b.me, o = b.opp, last = o.hist?.[o.hist.length - 1];
  const bond = Math.round(Math.max(0, Math.min(100, (me.trust ?? 50) - 5 * (me.resent || 0))));
  const obey = Math.round(Math.max(0.4, Math.min(0.98, 0.65 + 0.33 * Math.pow(bond / 100, 0.8) - 0.03 * (me.wounds || 0) - ((me.hunger ?? 80) < 20 ? 0.05 : 0) - (me.rattled ? 0.1 : 0))) * 100);
  const next = (me.turns || 0) + 1;
  const tips = [
    next === 1 && '⚡ is energy: moves cost it, +2 a turn. 🔥 is the finisher: win 3 turns to unlock it.',
    (o.focus || 0) >= 3 && '⚠️ Rival\'s finisher is ready. 🛡️ Guard softens it.',
    (me.focus || 0) >= 3 && '🔥 Your finisher is ready. It can\'t be dodged!',
    o.en < 1 && '😮‍💨 Rival is out of energy: only Quick or Guard. 🌀 Feint breaks Guard.',
    o.en < 3 && 'Rival is low on energy: no 💥 Heavy blow this turn.',
    o.rattled && `${o.name} is rattled and may not listen this turn.`,
    next === 2 && statMult(me.off || 0, o.def || 0) >= 1.15 && `🗡️ Your Offense beats its Defense: your hits land x${statMult(me.off || 0, o.def || 0).toFixed(1)}.`,
    next === 2 && statMult(o.off || 0, me.def || 0) >= 1.15 && `⚠️ Its Offense beats your Defense: its hits land x${statMult(o.off || 0, me.def || 0).toFixed(1)}. 🛡️ Guard helps.`,
    obey < 80 && next === 2 && `♥ ${me.name} obeys about ${obey}% of the time. Care builds trust.`,
    next >= 6 && `🔥 Sudden heat: every hit lands x${(1 + 0.2 * (next - 5)).toFixed(1)}.`,
    (() => { const c = Object.entries(COMBOS).find(([, c]) => c.after === last); return c && (c[0] !== 'heavy' || o.en >= 3) && `${o.name} could follow up with ${c[1].name} (${c[1].tip}).`; })(),
    last && `Rival used ${moveLabel(o, last)} last. A glowing move beats it.`,
  ].filter(Boolean);
  return esc(tips[0] || 'Pick a move before the timer runs out.');
}
const MOVE_ICON = { quick: '⚡', heavy: '💥', feint: '🌀', guard: '🛡️', dodge: '💨', sig: '✨', elder: '👑', finish: '🔥' };
const ATTACKS = ['quick', 'heavy', 'feint', 'sig', 'elder', 'finish'];
const EL_FX = { ember: ['#ff7a1a', '#ffd23f'], moss: ['#5fbf4a', '#c8f07a'], pud: ['#3aa0ff', '#b8e6ff'], air: ['#e8eef5', '#9fb4c8'] };
/** Particles for a signature, elder or finishing move, in the attacker's element colors. */
function burst(sp, side, delay) {
  const [a, b] = EL_FX[sp] || EL_FX.air;
  return `<span class="burst ${side}" style="animation-delay:${delay}s">${Array.from({ length: 14 }, (_, i) => { const ang = (i / 14) * 6.283, r = 40 + (i % 3) * 22; return `<i style="--x:${Math.round(Math.cos(ang) * r)}px;--y:${Math.round(Math.sin(ang) * r * 0.7)}px;background:${i % 2 ? a : b};animation-delay:${delay}s"></i>`; }).join('')}</span>`;
}
/** The clash: a pre-rendered Flow VFX clip per element (fire, water, nature, storm on black), screen-blended over
 *  the arena so only the glowing smoke, flames, spray and sparks show. Two different elements mix side by side. */
const CLASH = sp => `/art/fx/clash-${sp}.mp4?v=${MEDIA_V}`;
const warmed = new Set();
function warmClash(...sps) { for (const sp of sps) if (sp && !warmed.has(sp)) { warmed.add(sp); fetch(CLASH(sp)).catch(() => warmed.delete(sp)); } }
function brawl(spA, spB, dur) {
  const off = () => (0.4 + Math.random() * 2.2).toFixed(2), v = (sp, cls) => `<video class="${cls}" src="${CLASH(sp)}#t=${off()}" autoplay muted playsinline preload="auto"></video>`;
  return `<div class="clash" style="--d:${dur}s">${spA === spB ? v(spA, 'c1') : v(spA, 'cl') + v(spB, 'cr')}<i class="cflash"></i></div>`;
}
/** The move-vs-move banner, lunges, hit numbers and bursts for one turn's reveal. */
function revealFx(b, p) {
  const R = FT.reveal; if (!R) return { me: '', op: '', layer: '' };
  const o = b.opp, mine = R.mine, theirs = R.theirs, fx = R.fx || [];
  const cloud = cloudOf(R);
  // when each Kino's attack lands (the rival's after yours); after a brawl cloud both results come out of it fast
  const tOp = cloud ? cloud + 0.2 : 0.75, tMe = cloud ? cloud + 0.55 : 1.45, tRead = cloud ? cloud + 1.05 : 1.9;
  const pop = (e, i, t) => {
    const lbl = e.k === 'note' ? esc(e.t || '') : e.k === 'hit' ? `−${e.n}` : e.k === 'heal' ? `+${e.n}` : e.k === 'block' ? 'BLOCKED!' : e.k === 'dodge' ? 'DODGED!' : e.k === 'miss' ? 'MISS' : e.k === 'read' ? (e.n >= 3 ? '🔥 FINISHER READY!' : `TURN WON ${e.n}/3`) : '';
    const extra = e.k === 'hit' && (e.crit || e.super) ? `<small>${e.crit ? '♥ BOND CRIT!' : 'SUPER!'}</small>` : '';
    // Damage numbers grow with the share of health they take: a scratch is small, a quarter of the bar is huge and gold.
    const share = e.k === 'hit' ? e.n / Math.max(1, (e.on === 'op' ? o.max : b.me.max) || 1) : 0;
    const tier = e.k !== 'hit' ? '' : share >= 0.25 || e.crit ? ' t3' : share >= 0.12 || e.big ? ' t2' : share < 0.06 ? ' t0' : '';
    return `<b class="pop ${e.on} ${e.k}${e.big ? ' big' : ''}${tier}" style="animation-delay:${(t + i * 0.22).toFixed(2)}s">${lbl}${extra}</b>`;
  };
  let iMe = 0, iOp = 0;
  const pops = fx.map(e => e.k === 'note' ? pop(e, 0, 0.2) : e.k === 'read' ? pop(e, 0, tRead) : e.on === 'op' ? pop(e, iOp++, tOp) : pop(e, iMe++, e.k === 'heal' ? tOp : tMe)).join('');
  const bigHit = fx.some(e => e.k === 'hit' && e.big);
  const special = m => m === 'sig' || m === 'elder' || m === 'finish';
  const layer = `<div class="vsban"><span>${MOVE_ICON[mine] || '…'} ${esc(moveLabel(b.me, mine))}</span><em>vs</em><span>${esc(moveLabel(o, theirs))} ${MOVE_ICON[theirs] || '…'}</span></div>${special(mine) ? burst(p.sp, 'op', tOp - 0.1) : ''}${special(theirs) ? burst(o.sp, 'me', tMe - 0.1) : ''}${cloud ? brawl(p.sp, o.sp, cloud) : ''}${pops}${bigHit ? `<i class="quake" style="animation-delay:${cloud ? (tOp - 0.75).toFixed(2) : 0}s"></i>` : ''}`;
  const fx3 = juice3D(b, p, fx, mine, theirs, tOp, tMe, tRead);
  // a Flow clip can't act out the hit, so the struck Kino flinches back with a flash when its hit lands
  const hitMe = fx.some(e => e.on === 'me' && e.k === 'hit'), hitOp = fx.some(e => e.on === 'op' && e.k === 'hit');
  if (cloud) return { ...fx3, cloud, tOp, tMe, me: ' dash' + (mine === 'guard' ? ' brace' : '') + (hitMe ? ' struck' : ''), op: ' dash2' + (theirs === 'guard' ? ' brace' : '') + (hitOp ? ' struck' : ''), layer };
  return { ...fx3, tOp, tMe, me: ATTACKS.includes(mine) ? ' lunge' : mine === 'guard' ? ' brace' : mine === 'dodge' ? ' hop' : '', op: ATTACKS.includes(theirs) ? ' lunge2' : theirs === 'guard' ? ' brace' : theirs === 'dodge' ? ' hop2' : '', layer };
}
/** 3D game juice for one turn's replay: per-Kino effect lists (ms after the replay starts) for kino3d.
 *  Hits burst in the attacker's element, heavy hits/counters/finishers get hit-stop + shake on both Kinos,
 *  clean blocks flash white, finishers swoop the camera in (harder in the weekend tournament), a knockout plays in slow motion. */
function juice3D(b, p, fx, mine, theirs, tOp, tMe, tRead = 1.9) {
  const o = b.opp, me = [], op = [], both = e => { me.push(e); op.push({ ...e }); };
  const lost = b.over === 'win' ? 'op' : b.over === 'lose' || b.over === 'dead' ? 'me' : '';
  const hits = { me: fx.filter(e => e.on === 'me' && e.k === 'hit').length, op: fx.filter(e => e.on === 'op' && e.k === 'hit').length };
  const seen = { me: 0, op: 0 }, idx = { me: 0, op: 0 };
  for (const e of fx) {
    if (e.k === 'note' && /HEAT/.test(e.t || '')) { both({ t: 200, k: 'flash', c: '#ff3a1a', s: 2.4 }); continue; }
    if (e.k === 'read') { if (e.n >= 3) (e.on === 'me' ? me : op).push({ t: Math.round(tRead * 1000), k: 'flash', c: '#ffc23a', s: 2.6 }); continue; }
    if (e.on !== 'me' && e.on !== 'op' || e.k === 'note' || e.k === 'heal') continue;
    const t = Math.round(((e.on === 'op' ? tOp : tMe) + idx[e.on]++ * 0.22) * 1000), list = e.on === 'me' ? me : op;
    const atk = e.on === 'me' ? o.sp : p.sp, finMove = e.on === 'op' ? mine === 'finish' : theirs === 'finish';
    if (e.k === 'hit') {
      seen[e.on]++;
      const ko = lost === e.on && seen[e.on] === hits[e.on], fin = finMove && seen[e.on] === 1, heavy = e.big || e.crit || e.counter || fin || ko;
      list.push({ t, k: 'hit', kind: atk, big: !!e.big, crit: !!e.crit, counter: !!e.counter, fin, ko });
      if (heavy) { const other = e.on === 'me' ? op : me; other.push({ t, k: 'stop', ms: fin || ko ? 110 : 80 }, { t, k: 'shake', a: fin || ko ? .055 : .035 }); }
      if (ko) both({ t: t + 90, k: 'slow', ms: 900 });
    } else if (e.k === 'block') { list.push({ t, k: 'flash', c: '#ffffff', s: 3 }, { t, k: 'burst', kind: 'air', p: .5 }); both({ t, k: 'stop', ms: 60 }); both({ t, k: 'shake', a: .02 }); }
    else if (e.k === 'dodge') list.push({ t, k: 'flash', c: '#9fe6ff', s: 1.6 });
  }
  const swoop = b.kind === 'tourney' ? .2 : .1;
  if (mine === 'finish') both({ t: Math.round((tOp - 0.45) * 1000), k: 'zoom', z: swoop, d: 650 });
  if (theirs === 'finish') both({ t: Math.round((tMe - 0.45) * 1000), k: 'zoom', z: swoop, d: 650 });
  return { fxMe: me, fxOp: op };
}
const MOVE_NAMES = { quick: 'Quick strike', heavy: 'Heavy blow', feint: 'Feint', guard: 'Guard', dodge: 'Dodge', sulk: 'Sulk', stunned: 'Stunned' };
const FINISH_NAMES = { ember: 'Blazing Finish', moss: 'Thornquake Finish', pud: 'Tidal Finish', air: 'Tempest Finish' };
function moveLabel(f, m) { return m === 'sig' ? POW[powKey(f)]?.[0] || 'Signature' : m === 'elder' ? ELD[f.sp]?.[0] || 'Elder power' : m === 'finish' ? FINISH_NAMES[f.sp] || 'Finisher' : MOVE_NAMES[m] || m; }

/** What a Kino needs right now, worst first, using the same lines as the game's warnings. Every Kino's needs tick,
 *  not just the active one's, so the Kino bar and cards flag the ones you aren't looking at. */
function needsOf(x) {
  if (!x || x.status !== 'alive' || inDen(S, Date.now())) return [];
  return [[x.health < 40, 'sick'], [x.hunger < 20, 'hungry'], [x.thirst < 20, 'thirsty'], [x.mood < 15, 'lonely'], [x.clean < 20, 'dirty']].filter(([on]) => on).map(([, t]) => t);
}

/* ---------------- Kino bar: the whole family, always in view ----------------
 * One row of portraits under the app bar on Home, Fight, Kinos and Talk. The active Kino is ringed in gold and named;
 * tap another to make it active without leaving the screen you're on. Eggs and open slots sit at the end, so a keeper
 * with one Kino can see there is room for more. Order is by hatch date, so faces don't jump around when you swap. */
let barKey = '';
function renderKinoBar() {
  const el = $('kinobar'), b = B(), busy = !!(b && !b.over), p = S.pet;
  const show = !!p && TAB !== 'more' && !(busy && TAB === 'home');
  el.hidden = !show; document.body.classList.toggle('has-kinobar', show);
  if (!show) { barKey = ''; return; }
  const kids = [...(p ? [{ x: p, i: -1 }] : []), ...S.roster.map((x, i) => ({ x, i }))].filter(({ x }) => x.status !== 'dead').sort((u, v) => (u.x.born || 0) - (v.x.born || 0));
  const open = Math.max(0, slots(S) - living(S).length), ready = S.eggs.filter(e => e.hatchIn <= 0).length;
  const key = [kids.map(({ x, i }) => [x.id, i, x.lvl, x.stage, x.branch, x.status, x.rest > 0, x.wounds, needsOf(x).join('+')].join(':')).join(), open, S.eggs.length, ready, busy, living(S).length, slots(S)].join('|');
  if (key === barKey) return; barKey = key;
  const flag = x => x.status !== 'alive' ? 'away' : needsOf(x).length ? 'need' : x.rest > 0 ? 'rest' : x.wounds ? 'hurt' : '';
  const face = ({ x, i }) => i < 0
    ? `<span class="kb on" aria-current="true"><span class="kb-pic"><img src="${kinoStill(x)}"${tintAttr(x)} alt=""></span><b>${esc(x.name)}</b></span>`
    : `<button class="kb ${flag(x)}" data-switch="${i}" data-stay="1" ${busy ? 'disabled' : ''} aria-label="Swap to ${esc(x.name)}, level ${x.lvl}${needsOf(x).length ? ', ' + needsOf(x).join(', ') : ''}"><span class="kb-pic"><img src="${kinoStill(x)}"${tintAttr(x)} alt=""></span><b>${esc(x.name)}</b></button>`;
  const eggs = S.eggs.map(e => `<button class="kb egg${e.hatchIn <= 0 ? ' ready' : ''}" data-tab="kinos" data-to="nursery" aria-label="${e.hatchIn <= 0 ? 'Egg ready to hatch' : 'Egg'}"><span class="kb-pic">${ic('egg')}</span><b>${e.hatchIn <= 0 ? 'Hatch!' : Math.ceil(e.hatchIn / 60) + 'h'}</b></button>`).join('');
  const slotsHtml = Array.from({ length: Math.max(0, open - S.eggs.length) }, () => `<button class="kb slot" data-tab="kinos" data-to="nursery" aria-label="Open Kino slot"><span class="kb-pic">${ic('plus')}</span><b>Open</b></button>`).join('');
  el.innerHTML = `<div class="kb-row">${kids.map(face).join('')}${eggs}${slotsHtml}</div>`;
}

function renderSide() {
  const p = S.pet, b = B();
  $('tools').hidden = !CFG.testTools;
  const st = x => x.status === 'alive' ? (x.rest > 0 ? 'resting' : x.wounds ? x.wounds + ' wound' + (x.wounds > 1 ? 's' : '') : 'well') : x.status === 'gone' ? 'ran away' : x.status;
  const busy = !!(b && !b.over), family = [...(p ? [{ x: p, i: null }] : []), ...S.roster.map((x, i) => ({ x, i }))].sort((u, v) => (u.x.born || 0) - (v.x.born || 0));
  const card = (x, i) => `<li class="kcard${i == null ? ' on' : ''}${x.status !== 'alive' ? ' away' : ''}${needsOf(x).length ? ' need' : ''}">${i == null ? '' : `<button class="kcard-hit" data-switch="${i}" ${busy ? 'disabled' : ''} aria-label="Care for ${esc(x.name)}"></button>`}<span class="kcard-pic"><img src="${kinoStill(x)}"${tintAttr(x)} alt="" loading="lazy"></span><span class="kcard-txt"><b>${esc(x.name)}</b><small>Lv ${x.lvl} · ${EL[x.sp]} · ${needsOf(x).length ? `<em class="kneed">${needsOf(x).join(', ')}</em>` : esc(st(x))}</small></span>${i == null ? `<em class="kcard-tag">${ic('check')} Active</em>` : `<em class="kcard-tag alt">${ic('swap')} Care for</em>`}</li>`;
  const open = Math.max(0, slots(S) - living(S).length), nextAt = [10, 25, 50].find(l => l > plevel(S));
  $('roster').innerHTML = `<h2>Your Kinos <span class="kcount">${living(S).length} / ${slots(S)}</span></h2><p class="note">${living(S).length > 1 ? `You're raising ${living(S).length} Kinos. The active one is the one you feed, train, talk to and fight with. Tap another to swap, from here or the row at the top of the screen.` : 'The active Kino is the one you feed, train, talk to and fight with. Hatch eggs to raise more and swap between them.'}</p><ul class="kcards">${family.map(({ x, i }) => card(x, i)).join('')}${Array.from({ length: open }, () => `<li class="kcard slot"><button class="kcard-hit" data-tab="kinos" data-to="nursery" aria-label="Open slot: get an egg"></button><span class="kcard-pic">${ic('plus')}</span><span class="kcard-txt"><b>Open slot</b><small>Hatch an egg to fill it</small></span></li>`).join('')}${nextAt ? `<li class="kcard slot locked"><span class="kcard-pic">${ic('lock')}</span><span class="kcard-txt"><b>Slot ${slots(S) + 1}</b><small>Opens at player level ${nextAt}</small></span></li>` : ''}</ul><p class="note">You level up by caring and battling. You're player level ${plevel(S)}.</p>`;
  $('supplies').innerHTML = `<h2>Supplies</h2><p class="note">${FOODS.map(f => f + ' ' + (S.inv[f] || 0)).join(' · ')} · Water ${S.inv.Water || 0}</p><p class="note">Forage for more, claim daily supplies, or buy them in the shop.</p><div class="actions"><button class="btn" data-act="daily" ${S.claimed === today() ? 'disabled' : ''}>${S.claimed === today() ? 'Daily supplies claimed' : 'Claim daily supplies'}</button></div>`;
  const free = living(S).length < slots(S);
  if (!(document.activeElement && document.activeElement.id && document.activeElement.id.startsWith('egg-'))) $('nursery').innerHTML = `<h2>Nursery</h2>${S.eggs.length ? `<ul class="pets">${S.eggs.map((e, i) => `<li><span>Egg of ${esc(e.parents.join(' × '))}${e.gen > 1 ? ` · gen ${e.gen}` : ''}<br><small>${e.hatchIn > 0 ? `Hatches in ${Math.ceil(e.hatchIn / 60)}h · ${eggHints(e).map(esc).join(' ')}` : free ? 'Ready to hatch!' : 'Ready, needs a free slot'}</small></span>${eggSvg(e)}${e.hatchIn > 0 ? `<button class="btn alt" data-warm="${i}" ${S.coins >= 40 ? '' : 'disabled'}>Warm it: half the time (40 coins)</button>` : `<span class="row" style="flex:1 1 200px"><input id="egg-${i}" maxlength="20" placeholder="Name it" aria-label="Name for this egg"><button class="btn" data-hatchegg="${i}" ${free ? '' : 'disabled'}>Hatch</button></span>`}</li>`).join('')}</ul>` : '<p class="note">No eggs. Breed a level 20 Kino, or buy a starter egg.</p>'}<div class="actions"><button class="btn alt" data-act="starter" ${S.coins >= 50 ? '' : 'disabled'}>Buy a starter egg (50 coins)</button></div>`;
  const q = S.q || { list: [] }, comm = S.comm || { mine: 0, claimed: [] }, tot = Math.min(CGOAL, Math.max(PANTRY, comm.mine)), pc = (tot / CGOAL) * 100;
  $('tasks').innerHTML = `<h2>Tasks</h2><ul class="pets">${q.list.map((x, i) => `<li><span><b>${QDEF[x.k][0]}</b> · ${x.n} / ${x.goal}<br><small>Reward: ${x.reward} coins</small></span><button class="btn" data-claimq="${i}" ${x.n >= x.goal && !x.claimed ? '' : 'disabled'}>${x.claimed ? 'Claimed' : 'Claim'}</button></li>`).join('')}</ul><p class="note">New tasks every day.</p>
  <h3 style="font-size:16px;margin-top:14px">Community goal: stock the pantry</h3><p class="note" style="margin-top:2px">Every keeper's foraging fills it. ${tot.toLocaleString()} of ${CGOAL.toLocaleString()} items this week. You added ${comm.mine}.</p><div class="bar" style="background:light-dark(#eadff1,#3a2c45);margin:8px 0"><b style="width:${pc}%;background:var(--leaf)"></b></div><div class="actions">${CMIL.map(([m, r, nd], i) => `<button class="btn alt" data-claimc="${i}" ${pc >= m && comm.mine >= nd && !comm.claimed.includes(i) ? '' : 'disabled'}>${m}%: ${comm.claimed.includes(i) ? 'claimed' : r + ' coins'}<br><small>you add ${nd}+</small></button>`).join('')}</div><p class="note">Resets weekly.</p>`;
  $('shop').innerHTML = `<h2>Shop</h2><ul class="pets">${Object.entries(SHOP).map(([k, [c, n, d]]) => `<li><span><b>${n}</b> · ${c} coins<br><small>${d}</small></span><button class="btn" data-buy="${k}" ${S.coins < c ? 'disabled' : ''}>Buy</button></li>`).join('')}</ul><p class="note">Items for a Kino apply to the one you're caring for. Need more coins? See coin packs above.</p>`;
  const lines = {};
  for (const x of allPets(S).filter(x => x.status !== 'dead')) (lines[x.line || x.name] ??= []).push({ n: x.name, g: x.gen || 1, s: x.status === 'lost' ? 'lost' : 'alive' });
  for (const g of S.graves) (lines[g.line || g.name] ??= []).push({ n: g.name, g: g.gen || 1, s: g.cause === 'ran away' ? 'lost' : g.cause === 'legend' ? 'legend' : 'grave' });
  const fam = Object.entries(lines).filter(([, v]) => v.length > 1 || v.some(x => x.g > 1));
  $('family').hidden = !fam.length;
  $('family').innerHTML = `<h2>Family tree</h2>${fam.map(([l, v]) => `<p><b>${esc(l)} line</b></p><ul class="log">${v.sort((a, b) => a.g - b.g).map(x => `<li><time>Gen ${x.g}</time><span>${esc(x.n)} · ${x.s}</span></li>`).join('')}</ul>`).join('')}`;
  $('chatTitle').textContent = p ? `Talk with ${p.name}` : 'Talk';
  const can = p && p.status === 'alive' && !(b && !b.over); $('say').disabled = !can; $('send').disabled = !can;
  const ch = $('chat'), atBottom = ch.scrollHeight - ch.scrollTop - ch.clientHeight < 40;
  ch.innerHTML = ''; for (const m of PC().slice(-30)) { const d = document.createElement('div'); d.className = 'msg ' + m.r; d.textContent = m.t; ch.appendChild(d); }
  if (!PC().length) { const d = document.createElement('div'); d.className = 'note'; d.textContent = p ? `Say hello. ${p.name} will remember how you treat it.` : 'Hatch a Kino to start talking.'; ch.appendChild(d); }
  if (atBottom) ch.scrollTop = ch.scrollHeight;
  const P = $('persona');
  if (!p) P.innerHTML = '<h2>Personality</h2><p class="note">Every Kino starts the same. How you care for it decides who it becomes.</p>';
  else {
    const c = p.care, lean = c.fierce >= c.gentle && c.fierce >= c.wild ? 'fierce' : c.wild > c.gentle ? 'wild' : 'gentle', k = p.known || {};
    const ex = expr(p.genes, p.lvl), hid = [];
    const rows = Object.keys(GENES).map(g => { const v = ex[g], z = ex[g + 'Z'], [a, bb] = p.genes[g], other = a === v ? bb : a; if (other !== v && other !== 'none' && other !== 'plain') hid.push(other + ' ' + GLABEL[g].toLowerCase()); if (v === 'none' || v === 'plain') return ''; return `<li><time>${GLABEL[g]}</time><span>${v}${z === 0 ? ` · grows in at level ${UNL[g][0]}` : z < 1 ? ` · ${Math.round(z * 100)}% grown` : ''}</span></li>`; }).join('');
    P.innerHTML = `<h2>${esc(p.name)}'s personality</h2>
    <div class="trait"><span>Gentle</span><div class="track"><b style="left:${p.bold}%"></b></div><span>Bold</span></div>
    <div class="trait"><span>Calm</span><div class="track"><b style="left:${p.play}%"></b></div><span>Playful</span></div>
    <div class="trait"><span>Wary</span><div class="track"><b style="left:${p.trust}%"></b></div><span>Trusting</span></div>
    <div class="facts">${STATS.map(k => `<div title="${esc(STAT_DESC[k])}"><small>${STAT_ICON[k]} ${STAT_NAME[k]}</small><strong>${shown(statsOf(p)[k])}</strong></div>`).join('')}<div title="3 more stat points every level"><small>Stat points</small><strong>${shown(total(p))} / ${budget(p)}</strong></div><div><small>Level</small><strong>${p.lvl}</strong></div><div><small>XP to next</small><strong>${p.lvl >= 50 ? 'Max' : p.xp + ' / ' + need(p.lvl) + (p.lvl >= 15 ? ' (ranked only)' : '')}</strong></div><div><small>Record</small><strong>${p.wins}–${p.losses}</strong></div><div><small>Element</small><strong>${EL[p.sp]}</strong></div><div><small>Role</small><strong>${ROLE[p.sp].n}</strong></div></div>
    <p class="note"><b>${ROLE[p.sp].n}:</b> ${ROLE[p.sp].d} Strong against ${BEATS[p.sp].map(x => EL[x]).join(' and ')}. Home ground: ${Object.values(REG).find(R => R.home === p.sp).n}.</p>
    <p class="note"><b>${POW[powKey(p)][0]}:</b> ${POW[powKey(p)][1]} Trained strength ${p.power}.</p>
    <p class="note">Loves: ${k.fav ? esc(p.fav) : 'not found yet'} · Hates: ${k.hate ? esc(p.hate) : 'not found yet'}${p.resent ? ` · Resentment ${p.resent}` : ''}${p.boost ? ` · XP boost x${p.boost}` : ''}${p.charm ? ' · Wearing a guardian charm' : ''}</p>
    <h3 style="font-size:16px;margin-top:12px">Traits</h3><ul class="log">${rows || '<li><span>Plain so far.</span></li>'}</ul>${hid.length ? `<p class="note">Hidden genes it can pass on: ${hid.join(', ')}.</p>` : ''}
    ${p.rivals && p.rivals.length ? `<p class="note">Rivals: ${p.rivals.map(r => esc(r.name)).join(', ')}</p>` : ''}
    ${p.mem && p.mem.length ? `<h3 style="font-size:16px;margin-top:12px">Core memories</h3><ul class="log">${p.mem.map(m => `<li><span>${esc(m)}</span></li>`).join('')}</ul>` : ''}
    <p class="note">${p.stage >= 2 ? `Elder form ${esc(SP[p.sp].evo2[p.branch])}. Elder power: ${ELD[p.sp][0]}, ${ELD[p.sp][1].toLowerCase()} ` : ''}${p.stage ? `Evolved into ${esc(SP[p.sp].evo[p.branch])} through ${p.branch === 'gentle' ? 'gentle care' : p.branch === 'fierce' ? 'training and battle' : 'neglect'}.` : `Evolves at level 5. Right now ${esc(p.name)} leans toward ${esc(SP[p.sp].evo[lean])} (${lean === 'gentle' ? 'gentle care' : lean === 'fierce' ? 'training and battle' : 'neglect'}).`}</p>`;
  }
  const fmt = t => { const d = (now() - t) / 6e4; return d < 1 ? 'now' : d < 60 ? Math.round(d) + 'm ago' : d < 1440 ? Math.round(d / 60) + 'h ago' : Math.round(d / 1440) + 'd ago'; };
  $('log').innerHTML = S.log.length ? S.log.slice(0, 25).map(l => `<li><time>${fmt(l.t)}</time><span>${esc(l.s)}</span></li>`).join('') : '<li><span class="note">Nothing yet.</span></li>';
  $('gravesP').hidden = !S.graves.length;
  $('graves').innerHTML = S.graves.map(g => `<li><time>${g.cause === 'ran away' ? 'Lost' : g.cause === 'legend' ? 'Legend' : 'Grave'}</time><span><b>${esc(g.name)}</b>, ${esc(g.kind)}, level ${g.lvl}. ${esc(g.epitaph)}</span></li>`).join('');
  $('fast').checked = !!S.fast;
}
// Leaderboards: real keepers only, refreshed by the server every few minutes.
let BOARDS = null, BLAST = 0, BTAB = localStorage.getItem('kinorix-board') || 'champions', BBAND = -1;
function loadBoards(force = false) {
  if (!force && Date.now() - BLAST < 120000) return;
  BLAST = Date.now();
  api('boards').then(d => { BOARDS = d.boards; renderBoards(); }).catch(() => {});
}
const BTABS = [['champions', '👑 Champions'], ['ladder', '🪜 Ranked'], ['fastest', '⚡ Fastest'], ['bloodlines', '🧬 Bloodlines']];
function renderBoards() {
  const el = $('boards'); if (!el || !S) return;
  const B = BOARDS, mine = new Set(allPets(S).map(p => p.id));
  const kind = x => speciesName({ sp: x.sp, stage: x.stage || 0, branch: x.branch });
  const who = x => `<span><b>${esc(x.name)}</b>${x.champ ? ' 👑' : ''}${x.alive === false ? ' 🪦' : ''}<small>${esc(x.keeper)} · ${esc(kind(x))} · Lv ${x.lvl}</small></span>`;
  const li = (i, x, v) => `<li class="${mine.has(x.id) ? 'me' : ''}${x.alive === false ? ' dead' : ''}${x.owner ? ' tap' : ''}"${x.owner ? ` data-keeper="${esc(x.owner)}" role="button" aria-label="See ${esc(x.keeper)}'s profile"` : ''}><b class="n">${i + 1}</b>${who(x)}<span class="v">${v}</span></li>`;
  const empty = m => `<p class="note">${m}</p>`;
  let body = '', info = '';
  if (!B) body = empty('Loading…');
  else if (BTAB === 'champions') {
    info = 'Tap a keeper to see their profile. Weekend titles first, then Kinos slain in death matches. 🪦 marks a Kino that has died.';
    body = B.champions.length ? `<ol class="board">${B.champions.map((x, i) => li(i, x, `${[x.titles && `${x.titles}🏆`, x.slays && `${x.slays}☠️`, x.defenses && `${x.defenses}🛡️`].filter(Boolean).join(' ') || '–'}<small><br>${x.w}–${x.l}</small>`)).join('')}</ol>` : empty('No titles or slays yet. The first weekend champion goes here.');
  } else if (BTAB === 'ladder') {
    if (BBAND < 0) { const lv = S.pet?.lvl || 1; BBAND = Math.max(0, B.ladder.findIndex(l => lv >= l.lo && lv <= l.hi)); }
    const L = B.ladder[BBAND] || B.ladder[0];
    info = 'Ranked wins in each level band. Needs 3 ranked fights to show up.';
    body = `<div class="btabs">${B.ladder.map((b, i) => `<button data-band="${i}" aria-pressed="${i === BBAND}">${b.label}</button>`).join('')}</div>` + (L.list.length ? `<ol class="board">${L.list.map((x, i) => li(i, x, `${x.rw}-${x.rl}${x.streak > 1 ? `<small><br>${x.streak} in a row</small>` : ''}`)).join('')}</ol>` : empty('Nobody in this band has 3 ranked fights yet.'));
  } else if (BTAB === 'fastest') {
    info = 'Quickest knockout in turns, then lowest average fight length. Needs 10 fights.';
    body = B.fastest.length ? `<ol class="board">${B.fastest.map((x, i) => li(i, x, `${x.fast} turns<small><br>avg ${x.avg} · ${x.kos} KOs</small>`)).join('')}</ol>` : empty('No Kino has 10 fights with a knockout yet.');
  } else {
    info = 'Families by titles, slays and wins across every generation. Breed with their studs in the Kinos tab.';
    body = B.bloodlines.length ? `<ol class="board">${B.bloodlines.map((L, i) => `<li${L.owner ? ` class="tap" data-keeper="${esc(L.owner)}" role="button"` : ''}><b class="n">${i + 1}</b><span><b>${esc(L.line)} line</b><small>${esc(L.keeper)} · ${L.members} Kino${L.members > 1 ? 's' : ''}, gen ${L.gen}${L.best ? ` · best ${esc(L.best.name)} Lv ${L.best.lvl}` : ''}</small></span><span class="v">${L.titles ? `${L.titles}🏆 ` : ''}${L.w}W<small><br>${L.slays} slays</small></span></li>`).join('')}</ol>` : empty('No bloodline has a win yet.');
  }
  el.innerHTML = `<h2>Leaderboards</h2><div class="btabs">${BTABS.map(([k, n]) => `<button data-board="${k}" aria-pressed="${k === BTAB}">${n}</button>`).join('')}</div><p class="note">${info}</p>${body}`;
}
const tfmt = t => new Date(t - SKEW).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
function renderTourney() {
  const el = $('tourney'); if (!el || !S) return;
  if (document.activeElement && document.activeElement.id === 'tname') return;
  const T = TOUR; if (!T) { el.innerHTML = '<h2>Weekend tournament</h2><p class="note">The first weekend tournament is coming soon.</p>'; return; }
  const p = S.pet, sc = T.sched, nowS = now();
  const name = e => e ? `${esc(e.keeper)}'s ${esc(e.name)}` : 'bye';
  const sched = `Sign-ups close ${tfmt(sc.close)}. Rounds run from ${tfmt(sc.rounds[0])} to ${tfmt(sc.rounds[sc.rounds.length - 1])}. Title match ${tfmt(sc.title)}. Each fight has a ${Math.round(sc.window / 60000)} minute window to start.`;
  let body = '';
  if (T.status === 'signup') {
    body += `<p class="note">${T.entries.length} entered · prize pool ${T.pool} coins · needs ${T.min} to run.</p>`;
    if (T.entered) body += `<div class="tbox">You're in with ${esc(T.entries.find(e => e && e.me)?.name || '')}. Keep it healthy and awake for Saturday.<div class="actions"><button class="btn alt" data-tour="withdraw">Withdraw and get ${T.fee} coins back</button></div></div>`;
    else if (TENTER && p) body += `<div class="tbox warn"><b>If ${esc(p.name)} loses a fight in this tournament, it dies.</b><p class="note">A guardian charm saves it once. Losing because your connection dropped for most of a fight only knocks it out, and so does losing to a Kino 8 or more levels above it. First-round pairs are matched by level. Winning a death match earns the fallen Kino's trophy and a bloodline egg.</p><div class="row"><input id="tname" maxlength="20" placeholder="Type ${esc(p.name)} to confirm" aria-label="Type your Kino's name to confirm"><button class="btn risk" data-tour="enter">Enter (${T.fee} coins)</button></div><div class="actions"><button class="btn alt" data-tour="cancel">Not now</button></div></div>`;
    else if (T.champion?.me && p && T.champion.name === p.name) body += `<p class="note">${esc(p.name)} is the champion, so it skips the bracket and defends the title on Sunday night.</p>`;
    else body += `<div class="actions"><button class="btn risk" data-tour="open" ${p && p.status === 'alive' && p.lvl >= T.lvl && !p.wounds ? '' : 'disabled'}>${p && p.lvl >= T.lvl ? (p.wounds ? 'Heal wounds to enter' : `Enter ${esc(p.name)}`) : `Entry needs level ${T.lvl}`}</button></div>`;
  } else if (T.status === 'cancelled') body += '<p class="note">This weekend was called off for lack of entries. Fees were refunded. Sign-ups reopen Monday.</p>';
  const mn = T.mine;
  if (mn) {
    const open = mn.st === 'open', live = mn.st === 'live';
    body += `<div class="tbox warn"><b>${mn.round === 'title' ? 'Title match' : `Round ${mn.round + 1}`}: vs ${name(mn.opp)}</b><p class="note">${live ? 'Fighting now.' : open ? `Window open until ${tfmt(mn.closesAt)}. If only one keeper shows up, that keeper advances and nobody dies.` : `Opens ${tfmt(mn.opensAt)}.`}</p>${open ? `<div class="actions"><button class="btn risk" data-tour="ready" ${mn.ready ? 'disabled' : ''}>${mn.ready ? (mn.oppReady ? 'Starting…' : 'Waiting for your rival…') : 'Fight now'}</button></div>` : ''}${mn.oppReady && !mn.ready ? '<p class="note">Your rival is ready.</p>' : ''}</div>`;
  }
  if (T.rounds.length) body += `<h3 style="font-size:16px;margin-top:10px">Bracket</h3>${T.rounds.map((R, i) => `<p class="note" style="margin:6px 0 2px"><b>Round ${i + 1}</b> · ${tfmt(sc.rounds[i])}</p><div class="bracket">${R.map(m => `<div>${m.w === 'a' ? '<b>' : ''}${name(m.a)}${m.w === 'a' ? '</b>' : ''} vs ${m.w === 'b' ? '<b>' : ''}${name(m.b)}${m.w === 'b' ? '</b>' : ''}${m.note && m.note !== 'out' ? ` · ${esc(m.note)}` : ''}${m.st === 'live' ? ' · live now' : ''}</div>`).join('')}</div>`).join('')}`;
  if (T.title) body += `<div class="tbox"><b>Title match:</b> ${esc(T.title.champ.name)} (champion, ${T.title.champ.streak} week${T.title.champ.streak > 1 ? 's' : ''}) vs ${name(T.title.challenger)}${T.title.result ? `<br>${esc(T.title.result)}` : ''}</div>`;
  const C = T.champion;
  body += `<h3 style="font-size:16px;margin-top:10px">Champion</h3><p class="note">${C ? `${esc(C.keeper)}'s ${esc(C.name)} · ${EL[C.sp]} · Lv ${C.lvl} · held ${C.streak} week${C.streak > 1 ? 's' : ''}${C.me ? ' · that\'s you!' : ''}` : 'No champion yet. This weekend\'s winner takes the title.'}</p>`;
  if (S.comeback > 0) body += `<div class="tbox">Comeback boost ready${S.comeback > 1 ? ` (x${S.comeback})` : ''}. ${p && p.status === 'alive' ? (p.lvl < 15 ? `Raise ${esc(p.name)} straight to level 15.` : `${esc(p.name)} is already 15+, so it gives 100 coins and 5 double-XP fights.`) : 'Hatch or choose a Kino to use it.'}<div class="actions"><button class="btn" data-act="comeback" ${p && p.status === 'alive' ? '' : 'disabled'}>Use comeback boost</button></div></div>`;
  if (T.hall?.length) body += `<h3 style="font-size:16px;margin-top:10px">Legend Hall</h3><ul class="log">${T.hall.map(h => `<li><time>${esc(h.week)}</time><span>${esc(h.note)}</span></li>`).join('')}</ul>`;
  if (S.trophies?.length) body += `<p class="note">Your trophies: ${S.trophies.slice(0, 8).map(x => esc(x.name)).join(', ')}</p>`;
  if (CFG.testTools) body += `<div class="actions"><button class="chip" data-tour="test">Test: run a fast tournament now</button></div>`;
  el.innerHTML = `<h2>Weekend tournament</h2><p class="note"><span class="deathtag">Death matches</span> Real keepers only. Level ${T.lvl}+, ${T.fee} coins. ${sched}</p>${body}`;
}
function openCloseup() {
  const p = S.pet; if (!p || p.status !== 'alive' || FIGHT) return;
  const ex = expr(p.genes, p.lvl), st = gst(p);
  const traits = Object.keys(GENES).map(g => ex[g] !== 'none' && ex[g] !== 'plain' ? `${GLABEL[g]}: ${ex[g]}${ex[g + 'Z'] === 0 ? ' (not grown yet)' : ex[g + 'Z'] < 1 ? ` (${Math.round(ex[g + 'Z'] * 100)}% grown)` : ''}` : '').filter(Boolean);
  // color genes: the color it shows, and a hidden one it can pass to its eggs
  const col = kinoColor(p), hid = col.alleles.find(a => a !== col.color);
  traits.unshift(`Color: ${col.shiny ? 'Shiny ' : ''}${col.name}${hid ? ` (carries ${COLORS[hid].shiny ? 'shiny ' : ''}${COLORS[hid].n})` : ''}`);
  const d = document.createElement('div'); d.className = 'closeup'; d.id = 'closeup'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', `${p.name} up close`);
  d.innerHTML = `<button class="cu-x" data-ui="closeup-x" aria-label="Close">✕</button><div class="cu-pet">${kinoMedia(p, { alt: esc(p.name), style: stateFilter(st) ? `filter:${stateFilter(st)}` : '' })}</div><div class="cu-card"><div class="cu-head"><h2>${esc(p.name)}</h2><button class="btn" data-ui="snap">📸 Save photo</button></div><p class="note">${esc(speciesName(p))} · ${EL[p.sp]} · Level ${p.lvl} · Gen ${p.gen || 1} of the ${esc(p.line || p.name)} line${p.wounds ? ` · ${p.wounds} wound${p.wounds > 1 ? 's' : ''}` : ''}${p.champion ? ' · Champion' : ''}</p><p class="note">Record ${p.wins}–${p.losses}. ${traits.length ? traits.join(' · ') : 'No visible traits yet. They grow in as it levels up.'}</p><h3 class="cu-rib">Ribbons</h3>${closeupRibbons(p)}</div>`; upgrade3D(d);
  document.body.appendChild(d);
}
/** Hearts left before a lost spar knocks the Kino out, with the time until the next one refills. */
function heartLine(p) {
  const h = heartsOf(p, now()), at = nextHeartAt(p, now());
  return '❤️'.repeat(h) + '🤍'.repeat(HEARTS - h) + (at ? ` next heart in ${Math.max(1, Math.ceil((at - now()) / 60000))}m` : '');
}
/** One line of fight record for the photo card: KOs, slays, titles and average fight length. */
function recLine(p) {
  const r = p.rec; if (!r || !r.f) return '';
  return [r.titles && `${r.titles} title${r.titles > 1 ? 's' : ''}`, r.slays && `${r.slays} slain`, `${r.kos || 0} KO${r.kos === 1 ? '' : 's'}`, `avg ${Math.round((r.turns / r.f) * 10) / 10} turns`, r.best > 2 && `best streak ${r.best}`].filter(Boolean).join(' · ');
}
async function snapKino() {
  const p = S.pet; if (!p) return;
  const st = gst(p), F = "Oxanium,Inter,Arial,sans-serif";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 400 500"><image href="${kinoStill(p)}" x="0" y="0" width="400" height="400" preserveAspectRatio="xMidYMax slice"${stateFilter(st) ? ` style="filter:${stateFilter(st)}"` : ''}/><rect y="400" width="400" height="100" fill="#0F1115"/><rect y="400" width="400" height="1.5" fill="#FFB23F" opacity=".7"/><text x="24" y="440" font-family="${F}" font-weight="700" font-size="26" fill="#fff">${esc(p.name)}</text><text x="24" y="468" font-family="${F}" font-size="14" fill="#C9D0D8">${esc(speciesName(p))} · ${EL[p.sp]} · Level ${p.lvl} · ${p.wins}–${p.losses}</text>${recLine(p) ? `<text x="24" y="489" font-family="${F}" font-size="12" fill="#9AA3AE">${esc(recLine(p))}</text>` : ''}${rackSvg(p, 376, 418)}<text x="376" y="476" text-anchor="end" font-family="${F}" font-weight="700" font-size="16" fill="#FFB23F" letter-spacing="2">KINORIX</text></svg>`;
  // A picture drawn from an SVG can't load other files, so the Kino art goes in as data.
  let out = svg;
  for (const href of new Set([...svg.matchAll(/href="(\/art\/[^"]+)"/g)].map(m => m[1]))) {
    try { const b = await (await fetch(href)).blob(); const u: string = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(b); }); out = out.split(`href="${href}"`).join(`href="${u}"`); } catch {}
  }
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(out);
  try { await img.decode(); } catch { return toast('Could not make the photo.'); }
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; c.getContext('2d').drawImage(img, 0, 0, 1080, 1350);
  const blob: Blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const name = `${p.name.replace(/[^\w-]+/g, '_') || 'kino'}-kinorix.png`, file = new File([blob], name, { type: 'image/png' });
  const nav: any = navigator;
  if (nav.canShare && nav.canShare({ files: [file] })) { try { await nav.share({ files: [file], title: p.name, text: `Meet ${p.name}, my Kino on Kinorix` }); } catch {} return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Photo saved');
}
function setTab(t) {
  TAB = t; localStorage.setItem('kinorix-tab', t);
  if (t === 'fight') loadBoards();
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.dataset.view === t));
  document.querySelectorAll('.tab').forEach(b => { if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  window.scrollTo(0, 0);
  if (S) renderKinoBar();
}
function badge(id, n) { const b = $('badge-' + id); if (!b) return; b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n || ''); }
function renderHud() {
  if (!S) return;
  fx.coins(S.coins); fx.studio(S.pet?.sp, !!(S.pet && S.pet.status === 'alive')); keeper.hud(S);
  const mn = TOUR?.mine, open = mn && (mn.st === 'open' || mn.st === 'live');
  $('hudTour').hidden = !open; if (open) $('hudTour').textContent = mn.st === 'live' ? 'Fighting' : mn.ready ? 'Waiting…' : 'Fight now!';
  const q = S.q || { list: [] };
  badge('more', q.list.filter(x => x.n >= x.goal && !x.claimed).length + (FRPING?.invite ? 1 : 0) + keeper.claimable(S, now()));
  badge('kinos', S.eggs.filter(e => e.hatchIn <= 0).length + (S.comeback > 0 ? 1 : 0) + S.roster.filter(x => needsOf(x).length).length);
  badge('fight', open && !mn.ready ? 1 : 0);
  const fh = $('fightHub'), p = S.pet;
  if (fh && p) {
    const ko = p.koUntil > now(), dis = !p || p.status !== 'alive' || ko || p.rest > 0;
    const key = [dis, p.energy >= 20, p.energy >= 15, p.name, !!FIGHT].join();
    if (fh.dataset.k !== key) {
      fh.dataset.k = key;
      fh.innerHTML = `<h2>Fight</h2><p class="note">${ko ? `${esc(p.name)} is knocked out. Wake it from Home.` : `Each fight costs ${esc(p.name)} 20 energy. ${heartLine(p)}: a lost spar or wild fight costs a heart, and only a loss with no hearts left knocks it out. Ranked losses knock out. Only the weekend tournament can kill.`}</p><div class="hub"><button class="btn risk" data-fight="queue" ${dis || p.energy < 20 || FIGHT ? 'disabled' : ''}>Ranked<small>XP to 50</small></button><button class="btn" data-act="spar" ${dis || p.energy < 20 || FIGHT ? 'disabled' : ''}>Spar<small>XP to 15</small></button><button class="btn" data-ui="forage" ${dis || p.energy < 15 || FIGHT ? 'disabled' : ''}>Forage<small>find food</small></button></div><button class="btn alt fr-hub" data-fr="goto">${ic('addfriend')} Spar a friend<small>&nbsp;· nobody gets hurt</small></button>`;
    }
  }
}
function renderHonors() { const el = $('honors'); if (!el) return; const h = badgeShelf(S); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } if (!S.pet || HATCH || (S.first && !S.first.done)) return; announceHonors(S, toast); }
function render() { if (!S) return; watchLevel(); renderKinoBar(); renderScreen(); renderBelow(); renderSide(); renderTourney(); renderHud(); renderHonors(); renderInvite(); keeper.panel(S); keeper.renderSheet(S); keeper.watch(S, !!LVLUP || !!(B() && !B().over) || !!HATCH || !!(S.first && !S.first.done)); audio.watch(S, FIGHT, QUEUE); }
const resetUi = () => { FOOD = TRAIN = REGPICK = BREED = false; };

/* ---------------- friends ---------------- */
// Friend codes and invite links only (no search, no chat). Friends can visit each other's Kinos,
// send one free gift a day, and challenge each other to friendly spars that never hurt a Kino.
let FR = null, FRPING = null, FROPEN = '', FRDEL = '', FRBUSY = false, FRLAST = 0;
function gotFriends(f) {
  const wasLive = FRPING?.live;
  if ('code' in f) FR = f;
  FRPING = { invite: f.invite, out: f.out, live: f.live };
  if (FR) { FR.invite = f.invite; FR.out = f.out; }
  if (f.live && !wasLive && !FIGHT) fightPoll(); // a friend accepted: jump into the fight
}
function loadFriends(force = false) {
  if (!force && Date.now() - FRLAST < 20000) return;
  FRLAST = Date.now();
  api('friends').then(() => renderFriends()).catch(() => {});
}
function pingFriends() {
  if (TAB === 'more' && Date.now() - FRLAST > 20000) return loadFriends();
  api('friends/ping').then(() => { renderInvite(); renderHud(); if (TAB === 'more') renderFriends(); }).catch(() => {});
}
const ago = t => { const m = (Date.now() - t) / 6e4; return m < 60 ? Math.max(1, Math.round(m)) + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
function friendKino(k) {
  return `<li class="fr-kino"><img src="${kinoStill(k)}"${tintAttr(k)} alt="" loading="lazy"><span><b>${esc(k.name)}</b><small>${esc(speciesName(k))} · Lv ${k.lvl}</small><small>${k.wins || 0}–${k.losses || 0}${k.gen > 1 ? ` · gen ${k.gen}` : ''}</small></span></li>`;
}
function renderFriends() {
  const el = $('friends'); if (!el || !S) return;
  if (document.activeElement && document.activeElement.id === 'frcode') return;
  if (!FR) { el.innerHTML = '<h2>Friends</h2><p class="note">Loading…</p>'; return; }
  const p = S.pet, can = p && p.status === 'alive' && !(p.koUntil > now()) && p.energy >= 20 && !FIGHT;
  const out = FR.out;
  const list = FR.friends.map(f => {
    const top = f.kinos[0], open = FROPEN === f.id;
    const status = f.online ? '<i class="fr-dot on"></i>Playing now' : f.seen ? `<i class="fr-dot"></i>Seen ${ago(f.seen)}` : '<i class="fr-dot"></i>New friend';
    const waiting = out && out.to === f.id && !out.declined;
    return `<li class="fr${open ? ' open' : ''}"><button class="fr-who" data-fr="view" data-id="${f.id}" aria-expanded="${open}">${top ? `<img src="${kinoStill(top)}" alt="">` : `<span class="fr-ph">${ic('kinos')}</span>`}<span><b>${esc(f.name)}</b><small>${status}</small><small>${top ? `${esc(top.name)} · Lv ${top.lvl}` : 'No Kino yet'}</small></span></button>
      <span class="fr-acts"><button class="btn" data-fr="spar" data-id="${f.id}" ${can && !waiting && top ? '' : 'disabled'}>${ic('spar')}${waiting ? 'Waiting' : 'Spar'}</button><button class="btn alt" data-fr="gift" data-id="${f.id}" ${f.gifted ? 'disabled' : ''}>${ic('gift')}${f.gifted ? 'Sent' : 'Gift'}</button></span>
      ${open ? `<div class="fr-den"><p class="note">${esc(f.name)}'s Kinos</p>${f.kinos.length ? `<ul class="fr-kinos">${f.kinos.map(friendKino).join('')}</ul>` : '<p class="note">No living Kinos right now.</p>'}<button class="linkbtn" data-fr="unfriend" data-id="${f.id}">${FRDEL === f.id ? 'Tap again to remove this friend' : 'Remove friend'}</button></div>` : ''}</li>`;
  }).join('');
  const status = out ? (out.declined ? `<div class="tbox fr-wait">${esc(out.name)} can't spar right now. Try again later.</div>` : `<div class="tbox fr-wait">Waiting for ${esc(out.name)} to accept your friendly spar… <button class="linkbtn" data-fr="cancel">Cancel</button></div>`) : '';
  el.innerHTML = `<h2>Friends</h2>
    <div class="fr-code"><span><small>Your friend code</small><b>${esc(FR.code)}</b></span><button class="btn" data-fr="share">${ic('share')} Invite</button><button class="btn alt" data-fr="copy">Copy</button></div>
    <form class="row fr-add" id="fradd"><input id="frcode" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Friend's code" aria-label="Friend's code"><button class="btn alt" ${FRBUSY ? 'disabled' : ''}>${ic('addfriend')} Add</button></form>
    ${status}
    ${FR.friends.length ? `<ul class="fr-list">${list}</ul>` : '<p class="note">No friends yet. Send your invite link to someone you know, or type their code above.</p>'}
    <p class="note">Friendly spars cost 10 energy and never knock out or hurt a Kino. Each friend can get one free gift from you a day. There's no chat, so only share your code with people you know. <button class="linkbtn" data-fr="newcode">Get a new code</button></p>`;
  $('fradd').onsubmit = async e => {
    e.preventDefault(); const code = $('frcode').value.trim(); if (!code || FRBUSY) return;
    FRBUSY = true; document.activeElement?.blur?.();
    try { const d = await api('friends', { k: 'add', code }); if (!d.error) $('frcode').value = ''; } catch { /* toast shown */ } finally { FRBUSY = false; }
    renderFriends(); render();
  };
}
function renderInvite() {
  let el = $('finvite');
  const inv = FRPING?.invite;
  if (!inv) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'finvite'; el.className = 'finvite'; el.setAttribute('role', 'alertdialog'); document.body.appendChild(el); }
  const key = inv.from + inv.name;
  if (el.dataset.k === key) return;
  el.dataset.k = key;
  el.innerHTML = `${ic('spar')}<span><b>${esc(inv.name)}</b> wants a friendly spar</span><span class="btns"><button class="btn" data-fr="accept">Fight</button><button class="btn alt" data-fr="decline">Not now</button></span>`;
}
async function friendClick(k, id) {
  if (k === 'goto') { setTab('more'); loadFriends(true); $('friends')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (k === 'view') { FROPEN = FROPEN === id ? '' : id; FRDEL = ''; return renderFriends(); }
  if (k === 'copy' || k === 'share') {
    track(k === 'copy' ? 'invite_copy' : 'invite_share');
    const url = `${location.origin}/?friend=${encodeURIComponent(FR.code.replace('-', ''))}`;
    const text = `Be my friend on Kinorix! My friend code is ${FR.code}.`;
    if (k === 'share' && navigator.share) { navigator.share({ title: 'Kinorix', text, url }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(k === 'copy' ? FR.code : `${text} ${url}`); toast(k === 'copy' ? 'Code copied' : 'Invite link copied'); } catch { toast(`Your code is ${FR.code}`); }
    return;
  }
  if (k === 'gift') { await act('gift', { id }); return loadFriends(true); }
  if (k === 'unfriend') {
    if (FRDEL !== id) { FRDEL = id; return renderFriends(); }
    FRDEL = ''; FROPEN = ''; await act('unfriend', { id }); return loadFriends(true);
  }
  const body = { k: k === 'spar' ? 'challenge' : k, id };
  if (k === 'accept' || k === 'decline') { $('finvite')?.remove(); FRPING = { ...FRPING, invite: null }; }
  try { await api('friends', body); } catch { /* toast shown */ }
  if (k === 'accept') sceneKey = '';
  renderFriends(); render();
}

/* ---------------- input ---------------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab],[data-act],[data-ui],[data-move],[data-fight],[data-tour],[data-pick],[data-breed],[data-hatchegg],[data-switch],[data-food],[data-drill],[data-buy],[data-pack],[data-claimq],[data-claimc],[data-warm],[data-region],[data-board],[data-band],[data-fr]');
  if (!t || !S) return;
  LASTTAP = t; setTimeout(() => { if (LASTTAP === t) LASTTAP = null; }, 0);
  const d = t.dataset;
  if (d.tab) { setTab(d.tab); if (d.to) $(d.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (d.fr) return friendClick(d.fr, d.id || '');
  if (d.ui === 'closeup-x') { $('closeup')?.remove(); return; }
  if (d.ui === 'snap') { track('photo'); snapKino(); return; }
  if (d.fight === 'queue' || d.act === 'spar' || d.ui === 'forage' || d.act === 'switch' || (d.switch != null && !d.stay)) setTab('home');
  if (d.pick) { pickSp = d.pick; document.querySelectorAll('.pick').forEach(x => x.setAttribute('aria-pressed', x.dataset.pick === pickSp)); sceneKey = ''; renderScreen(); return; }
  if (d.ui) {
    const u = d.ui; resetUi();
    if (u === 'feed') FOOD = true; else if (u === 'forage') REGPICK = true; else if (u === 'train') TRAIN = true;
    return renderBelow();
  }
  if (d.region) { resetUi(); return act('forage', { region: d.region }); }
  if (d.food) { resetUi(); squashHome(); return act('feed', { food: d.food }); }
  if (d.drill) {
    if (drills.running() || busy) return;
    const p = S.pet; if (!p || p.energy < 25) return;
    const stars = await drills.play(d.drill, p);
    if (stars == null) return; // backed out during the countdown: nothing spent
    await act('train', { drill: d.drill, stars });
    TRAIN = !!S.pet && S.pet.status === 'alive'; return renderBelow(); // keep the drill menu up so "again" is one tap
  }
  if (d.move) return lockMove(d.move);
  if (d.fight) { resetUi(); sceneKey = ''; return fightPost(d.fight); }
  if (d.board) { BTAB = d.board; localStorage.setItem('kinorix-board', BTAB); renderBoards(); return; }
  if (d.band) { BBAND = +d.band; renderBoards(); return; }
  if (d.tour) {
    if (d.tour === 'open') { TENTER = true; renderTourney(); return; }
    if (d.tour === 'cancel') { TENTER = false; renderTourney(); return; }
    const body = { k: d.tour };
    if (d.tour === 'enter') body.name = ($('tname')?.value || '').trim();
    document.activeElement?.blur?.();
    try { await api('tourney', body); } catch { /* toast shown */ }
    if (d.tour === 'enter' && TOUR?.entered) TENTER = false;
    if (d.tour === 'ready') fightPoll();
    return render();
  }
  if (d.warm != null) return act('warm', { i: +d.warm });
  if (d.claimq != null) return act('claimQ', { i: +d.claimq });
  if (d.claimc != null) return act('claimC', { i: +d.claimc });
  if (d.buy) return act('buy', { item: d.buy });
  if (d.pack) return choosePack(d.pack);
  if (d.switch != null) { const nx = S.roster[+d.switch]; resetUi(); sceneKey = ''; await act('switch', { i: +d.switch }); if (nx && S.pet?.id === nx.id) { toast(`${nx.name} is your active Kino now`); } return; }
  if (d.breed != null) { resetUi(); return act('breed', { i: +d.breed }); }
  if (d.hatchegg != null) { const i = +d.hatchegg; const name = ($('egg-' + i)?.value || '').trim(); document.activeElement?.blur?.(); sceneKey = ''; return act('hatchEgg', { i, name }); }
  const a = d.act;
  if (a === 'hatch') return startHatch();
  if (a === 'breedopen') { resetUi(); await act('breedopen'); if (S.offers) { BREED = true; renderBelow(); } return; }
  if (a === 'stud') return act('stud', { on: d.on === '1' });
  if (['again', 'home', 'forfeit', 'honor', 'tlvl'].includes(a)) { resetUi(); sceneKey = ''; }
  if (['water', 'play', 'clean'].includes(a)) squashHome();
  return act(a);
});
/** Springy bounce on the Home Kino (3D only) when it is cared for or tapped. */
function squashHome(amt = 1) { (document.querySelector('#screen .k3d-host') as any)?.__k3d?.squash(amt); }
document.addEventListener('pointerdown', e => { const h = (e.target as HTMLElement).closest?.('.closeup .cu-pet'); if (h) (h.querySelector('.k3d-host') as any)?.__k3d?.squash(.8); });
$('screen').addEventListener('click', () => { if (S && !S.pet) { if (HATCH) tapEgg(); else startHatch(); return; } if ($('screen').classList.contains('home')) { audio.voice(S?.pet, S?.pet?.mood < 30 ? 'sad' : 'happy'); openCloseup(); } });
$('chatform').addEventListener('submit', async e => {
  e.preventDefault();
  const t = $('say').value.trim(); if (!t || !S.pet) return;
  $('say').value = '';
  S.pet.chat = [...PC(), { r: 'you', t }, { r: 'pet', t: '…' }]; renderSide();
  try { await api('chat', { text: t }); audio.voice(S.pet); } catch { S.pet.chat.splice(-2, 2); }
  renderSide();
});
$('fast').addEventListener('change', e => act('fast', { on: e.target.checked }));
$('signout').addEventListener('click', signOut);
audio.mountSettings($('soundSettings'));

/* install to home screen */
let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
$('installBtn').addEventListener('click', async () => { if (!deferred) return; track('install'); deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').hidden = true; });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

press.init({ sound: () => audio.press(), hapticsOn: () => audio.hapticsOn() });
keeper.init({ act, now, state: () => S, sound: k => audio.keeper(k), fx: () => {}, get: id => api('keeper', { id }), still: k => kinoStill(k), kind: k => speciesName(k), myId: () => 'me' });
{ // Analytics: where this player first came from (?src=reddit, utm_source, a friend link, or the referring site).
  const u = new URL(location.href), q = u.searchParams;
  if (!localStorage.getItem('kinorix-src')) {
    let src = q.get('src') || q.get('utm_source') || (q.get('friend') ? 'friend' : '');
    if (!src && document.referrer) { try { const h = new URL(document.referrer).hostname; if (h && h !== location.hostname) src = h; } catch { /* bad referrer */ } }
    localStorage.setItem('kinorix-src', (src || 'direct').slice(0, 40));
  }
  let tidy = false;
  for (const k of ['src', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) if (q.has(k)) { q.delete(k); tidy = true; }
  if (tidy) history.replaceState(null, '', u.pathname + u.search + u.hash);
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('a[href*="discord.gg"]')) track('discord_click'); }, true);
{ // ?friend=CODE invite links: remember the code through sign-up, then add the friend once in the game.
  const u = new URL(location.href), fc = u.searchParams.get('friend');
  if (fc) { localStorage.setItem('kinorix-friend', fc.slice(0, 12)); u.searchParams.delete('friend'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
}
boot().catch(e => { console.error(String(e && e.stack)); document.body.insertAdjacentHTML('afterbegin', '<p class="err" style="padding:20px">Kinorix could not reach its server. Refresh to try again.</p>'); });
