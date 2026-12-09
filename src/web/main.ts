// @ts-nocheck
// Kinorix web client. It shows state and sends intents; the server decides every outcome.
import { createClient } from '@supabase/supabase-js';
import { SP, EL, ROLE, REG, POW, ELD, FOODS, QDEF, CGOAL, CMIL, SHOP, GENES, UNL, GLABEL, BEATS, BREED_LVL, BLOOD_LVL, STUD_FEE, STUD_REWARD, FREE_CHAT_PER_DAY, need, powKey } from '../game/data';
import { Game, speciesName, plevel, slots, living, allPets, deathRisk, expr, eggHints, dayKey } from '../game/engine';
import { petSvg, eggSvg, backdrop } from './art';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let CFG = null, sb = null, TOKEN = '', S = null, PANTRY = 0, SKEW = 0, busy = false;
let CONF = false, FOOD = false, REGPICK = false, BREED = false, ARENA = false, pickSp = 'ember', sceneKey = '', bubbleT = 0, bubbleTxt = '';
const now = () => Date.now() + SKEW;
const today = () => dayKey(S, now());

/* ---------------- network ---------------- */
async function api(path, body) {
  const r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + TOKEN }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { await signOut(); throw new Error('signed out'); }
  if (!r.ok) { toast(d.error || 'Something went wrong.'); throw new Error(d.error || r.status); }
  if (d.state) { S = d.state; PANTRY = d.pantryTotal || 0; SKEW = (d.now || Date.now()) - Date.now(); }
  if (d.msg) say(d.msg, d.msgMs);
  return d;
}
async function act(k, a = {}) {
  if (busy && k !== 'move') return;
  busy = true;
  try { await api('act', { k, a }); } catch { /* toast shown */ } finally { busy = false; }
  if (!S.ageOk) return showSetup();
  render();
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }

/* ---------------- sign-in ---------------- */
async function boot() {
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
function showSignIn(msg = '') {
  $('game').hidden = true; const g = $('gate'); g.hidden = false;
  const needCaptcha = !!CFG.hcaptchaSiteKey;
  g.innerHTML = `<h1>Kinorix</h1><p>Raise a pet that remembers how you treat it. Battle, breed and build a bloodline with other players.</p>
  ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
  ${needCaptcha ? '<div id="captcha" style="margin:12px 0"></div>' : ''}
  <div class="actions" style="flex-direction:column;align-items:stretch">
    <button class="btn" id="guest">Play now as a guest</button>
    <button class="btn alt" id="google">Continue with Google</button>
  </div>
  <form class="row" id="magic"><input type="email" id="email" placeholder="Email for a sign-in link" required><button class="btn alt">Send link</button></form>
  <p class="note">Guests can link an email later to keep their pets on another device.</p>`;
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
async function signOut() { if (sb) await sb.auth.signOut(); else localStorage.removeItem('kinorix-dev-id'); location.reload(); }
function showSetup() {
  $('game').hidden = true; const g = $('gate'); g.hidden = false;
  g.innerHTML = `<h1>Welcome, keeper</h1><p>One quick step before your egg hatches.</p>
  <form id="setup"><div class="row"><input type="text" id="kname" maxlength="20" placeholder="Your keeper name (other players see it)" required></div>
  <label><input type="checkbox" id="adult" required> I am 18 or older and agree to the <a href="/terms.html" target="_blank">terms</a> and <a href="/privacy.html" target="_blank">privacy policy</a>.</label>
  <p class="note">Pets in Kinorix can die for good in blood matches or from neglect. Pet chat is written by AI.</p>
  <div class="actions"><button class="btn">Start</button></div></form>`;
  $('setup').onsubmit = async e => { e.preventDefault(); await act('setup', { adult: $('adult').checked, name: $('kname').value, tzOff: new Date().getTimezoneOffset() }); if (S.ageOk) start(); };
}
async function start() {
  try { await api('state'); } catch { return; }
  if (!S.ageOk) return showSetup();
  $('gate').hidden = true; $('game').hidden = false;
  if (S.tzOff !== new Date().getTimezoneOffset()) api('act', { k: 'tz', a: { tzOff: new Date().getTimezoneOffset() } }).catch(() => {});
  $('who').textContent = `Signed in as ${S.name || 'keeper'}${sb ? '' : ' (local dev mode)'}.`;
  $('aiNote').textContent = CFG.ai ? `Replies come from Claude, using your pet's personality, mood and memories. ${FREE_CHAT_PER_DAY} free messages a day.` : 'Pet AI is not switched on for this server yet, so your pet uses simple lines.';
  sceneKey = ''; $('below').dataset.mode = ''; render();
  if (!window.__loop) {
    window.__loop = 1;
    let n = 0;
    setInterval(() => {
      if (!S || $('game').hidden) return;
      const before = S.pet && S.pet.status;
      new Game(S, { now: now(), pantryTotal: PANTRY, testTools: CFG.testTools }).advance(); // display only; the server is the authority
      if (S.pet && S.pet.status !== before) sceneKey = '';
      renderScreen(); renderBelow(); if (++n % 5 === 0) renderSide();
      if (n % 60 === 0 && !busy) api('state').then(render).catch(() => {});
      if (Date.now() > bubbleT) $('bubble')?.classList.remove('on');
    }, 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) api('state').then(render).catch(() => {}); });
  }
}

/* ---------------- rendering (ported from the prototype) ---------------- */
const B = () => S.battle;
const PC = () => (S.pet ? S.pet.chat || [] : []);
const gst = p => ({ mood: p.mood, energy: p.energy, clean: p.clean, health: p.health, g: expr(p.genes, p.lvl), wounds: p.wounds, scars: (p.wins || 0) > 0 && p.bloodWin ? Math.min(4, 1 + ((p.losses || 0) > 3 ? 2 : 0)) : 0 });
function say(t, ms = 4000) { bubbleTxt = t; bubbleT = Date.now() + ms; const b = $('bubble'); if (b) { b.textContent = t; b.classList.add('on'); } }

function renderScreen() {
  const p = S.pet, el = $('screen'), b = B(); let key, html;
  if (!p) { key = 'egg'; html = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice">${backdrop()}<ellipse cx="200" cy="232" rx="44" ry="8" fill="#000" opacity=".16"/><g class="bob"><path d="M200 120C232 120 246 170 246 196C246 222 226 234 200 234S154 222 154 196C154 170 168 120 200 120Z" fill="#fff6e6" stroke="#36194a" stroke-width="3"/><path d="M166 182l14-10 12 10 12-10 12 10 12-10 14 10" stroke="#ffc83d" stroke-width="6" fill="none" stroke-linejoin="round"/><circle cx="184" cy="208" r="6" fill="#ff8fb1"/><circle cx="216" cy="150" r="5" fill="#6dbb5a"/></g></svg><div class="hud"><span class="tag">Choose an egg below</span></div>`; }
  else if (b) {
    key = 'b' + JSON.stringify(b); const o = b.opp;
    const fx = c => [c.burn && 'Burned', c.poison && 'Poison x' + c.poison, c.shield && 'Shielded', c.thorns && 'Thorns', c.regen && 'Regrowing', c.murk && 'Blinded', c.skip && 'Tangled'].filter(Boolean).join(' · ');
    html = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice">${backdrop(b.region)}<g transform="translate(110 84) scale(.8) translate(-100 0)"><g class="bob">${petSvg(p.sp, p.stage, p.branch, { ...gst(p), mood: b.over === 'lose' || b.over === 'dead' ? 20 : 70, clean: 100, health: 100, dead: b.over === 'dead' })}</g></g><g transform="translate(290 84) scale(-.8 .8) translate(-100 0)">${petSvg(o.sp, o.stage, o.branch, { mood: b.over === 'win' ? 20 : 50, energy: 50, clean: 100, health: 100, g: expr(o.genes, o.lvl) })}</g></svg><div class="hp"><div>${esc(p.name)} · ${EL[p.sp]} · ${b.me.hp}/${b.me.max}<i><b style="width:${(b.me.hp / b.me.max) * 100}%"></b></i><small>${fx(b.me)}</small></div><div>${esc(o.name)} · ${EL[o.sp]} · Lv ${o.lvl}${b.pvp ? ` · ${esc(b.pvp.owner)}` : ''}<i><b style="width:${(o.hp / o.max) * 100}%;background:#e5484d"></b></i><small>${fx(o)}</small></div></div>`;
  } else if (['dead', 'lost', 'legend'].includes(p.status)) {
    key = 'dead' + p.status;
    html = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice">${backdrop()}${p.status !== 'lost' ? `<ellipse cx="200" cy="232" rx="60" ry="9" fill="#000" opacity=".2"/><path d="M160 232V150C160 118 240 118 240 150V232Z" fill="${p.status === 'legend' ? '#f2c94c' : '#b7aebf'}" stroke="#4a3f52" stroke-width="3"/><path d="M168 228V152C168 128 192 124 200 124" stroke="#fff" stroke-width="4" opacity=".4" fill="none"/><text x="200" y="168" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="20" fill="#36194a">${esc(p.name)}</text><text x="200" y="192" text-anchor="middle" font-family="Nunito,sans-serif" font-size="13" fill="#36194a">Lv ${p.lvl} · ${esc(speciesName(p))}</text><circle cx="170" cy="230" r="6" fill="#ff8fb1"/><circle cx="182" cy="232" r="5" fill="#ffc83d"/>` : `<path d="M150 232l50-40 50 40" stroke="#8a6a4a" stroke-width="6" fill="none"/><text x="200" y="180" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="18" fill="#36194a">${esc(p.name)} is gone</text>`}</svg>`;
  } else if (p.status === 'gone') {
    key = 'gone';
    html = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice">${backdrop()}<path d="M120 232C150 226 170 236 200 230S260 224 290 232" stroke="#6b4a2b" stroke-width="4" stroke-dasharray="4 10" fill="none"/><rect x="150" y="150" width="100" height="56" rx="8" fill="#fff6e6" stroke="#36194a" stroke-width="3"/><text x="200" y="176" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="16" fill="#36194a">${esc(p.name)} ran away</text><text x="200" y="196" text-anchor="middle" font-family="Nunito,sans-serif" font-size="12" fill="#36194a">Search before the trail goes cold</text></svg>`;
  } else {
    const st = gst(p), h = new Date().getHours();
    key = [p.id, p.lvl, p.sp, p.stage, p.branch, p.mood > 65 ? 2 : p.mood < 30 ? 0 : 1, p.mood > 45, p.energy < 8, p.clean < 30, p.health < 40, p.wounds, h < 6 || h >= 20].join();
    html = `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice">${backdrop(S.region)}<g transform="translate(300 204)"><ellipse cx="22" cy="24" rx="26" ry="5" fill="#000" opacity=".15"/><path d="M0 8h44l-6 16H6Z" fill="#e5484d"/><ellipse cx="22" cy="8" rx="22" ry="5" fill="#c23a3f"/><ellipse cx="22" cy="7" rx="16" ry="3" fill="${p.hunger > 40 ? '#c98a4a' : '#7a3030'}"/></g><g transform="translate(100 46)"><g class="bob">${petSvg(p.sp, p.stage, p.branch, st)}</g></g></svg><div class="hud"><span class="tag">${esc(p.name)} · ${esc(speciesName(p))}</span><span class="tag">Lv ${p.lvl}</span></div>`;
  }
  if (key !== sceneKey) { sceneKey = key; el.innerHTML = html + '<div class="bubble" id="bubble"></div>'; if (Date.now() < bubbleT) { $('bubble').classList.add('on'); $('bubble').textContent = bubbleTxt; } }
}

function renderBelow() {
  const p = S.pet, el = $('below'), b = B();
  const mode = !p ? 'hatch' : b ? 'battle' + (b.over || '') + (b.over ? '' : JSON.stringify(b.me.hp)) : p.status === 'gone' ? 'gone' + p.searches : p.status !== 'alive' ? 'over' + S.roster.length : REGPICK ? 'reg' + plevel(S) + '-' + (p.energy >= 15) : CONF ? 'conf' : ARENA ? 'arena' + (p.energy >= 20) : BREED ? 'breed' + S.coins + (S.offers?.at || '') : FOOD ? 'food' + FOODS.map(f => S.inv[f]).join() : 'alive';
  const fresh = el.dataset.mode !== mode; el.dataset.mode = mode;
  if (mode === 'hatch') { if (fresh) el.innerHTML = `<div class="hatch"><div class="picks">${Object.keys(SP).map(k => `<button class="pick" data-pick="${k}" aria-pressed="${k === pickSp}"><svg viewBox="0 10 200 185">${petSvg(k, 0, null, { mood: 70, energy: 80, clean: 100, health: 100 })}</svg><b>${SP[k].n}</b><small>${EL[k]} · ${ROLE[k].n} · ${POW[k + ':base'][0]}</small><small>${SP[k].blurb}</small></button>`).join('')}</div><div class="row"><input id="petname" maxlength="20" placeholder="Name your pet" aria-label="Pet name"><button class="btn" data-act="hatch">Hatch</button></div></div>`; return; }
  if (!fresh && mode !== 'alive') return;
  if (FOOD && !b && p.status === 'alive') { const k = p.known || {}; el.innerHTML = `<div class="confirm"><h3>What should ${esc(p.name)} eat?</h3><p>Every pet has a favorite and a food it hates. Find out by watching how it reacts.</p><div class="actions">${FOODS.map(f => `<button class="btn" data-food="${f}" ${S.inv[f] > 0 ? '' : 'disabled'}>${f} (${S.inv[f] || 0})${k.fav && f === p.fav ? ' (loves)' : k.hate && f === p.hate ? ' (hates)' : ''}</button>`).join('')}<button class="btn alt" data-ui="back">Back</button></div></div>`; return; }
  if (REGPICK && !b && p.status === 'alive') { el.innerHTML = `<div class="confirm"><h3>Where should ${esc(p.name)} forage?</h3><p>Costs 15 energy. Pets find more and fight 15% harder on their home ground. Wild pets may jump out. Everything you find also fills the community pantry.</p><div class="mates">${Object.entries(REG).map(([k, R]) => { const lock = plevel(S) < R.lvl, home = R.home === p.sp; return `<div class="mate"><div><b>${R.n}</b> · home of ${EL[R.home]} pets${home ? ' · <b>home ground</b>' : ''}<br><small>${R.d} Wild fight chance ${Math.round(R.risk * 100)}%.${lock ? ` Opens at player level ${R.lvl}.` : ''}</small></div><button class="btn" data-region="${k}" ${lock || p.energy < 15 ? 'disabled' : ''}>${lock ? 'Locked' : 'Go'}</button></div>`; }).join('')}</div><div class="actions"><button class="btn alt" data-ui="back">Back</button></div></div>`; return; }
  if (CONF && !b && p.status === 'alive') { el.innerHTML = `<div class="confirm"><h3>Blood match</h3><p>Win for triple XP, 30 coins and a shot past level 15. Lose, and there is a ${deathRisk(p)}% chance ${esc(p.name)} dies for good. Otherwise it takes a wound. Wounds make the next fight riskier, and each heals after about 12 hours of good care.${p.charm ? ' Its guardian charm will save it once.' : ''}</p><div class="actions"><button class="btn risk" data-act="fight">Fight (20 energy)</button><button class="btn alt" data-ui="back">Back</button></div></div>`; return; }
  if (ARENA && !b && p.status === 'alive') { el.innerHTML = `<div class="confirm"><h3>Arena</h3><p>Challenge another player's pet near level ${p.lvl}. They fight on their own while their keeper is away. An arena match is safe for both pets. In an arena blood match, ${esc(p.name)} can die if it loses (${deathRisk(p)}% risk); the defender can only be wounded.</p><div class="actions"><button class="btn" data-act="arena" data-blood="0" ${p.energy >= 20 ? '' : 'disabled'}>Arena match (20 energy)</button>${p.lvl >= BLOOD_LVL ? `<button class="btn risk" data-act="arena" data-blood="1" ${p.energy >= 20 ? '' : 'disabled'}>Arena blood match</button>` : ''}<button class="btn alt" data-ui="back">Back</button></div></div>`; return; }
  if (BREED && !b && p.status === 'alive') {
    const L = S.offers && S.offers.petId === p.id ? S.offers.list : [];
    el.innerHTML = `<div class="confirm"><h3>Choose a partner</h3><p>You keep the egg. Another keeper's champion costs ${STUD_FEE} coins (you have ${S.coins}), and its keeper earns ${STUD_REWARD}. Your pets breed for free. Both parents rest for a day afterwards.</p><div class="mates">${L.map((m, i) => `<div class="mate"><svg viewBox="0 10 200 185">${petSvg(m.sp, m.stage, m.branch, { mood: 70, energy: 80, clean: 100, health: 100, g: expr(m.genes, m.lvl) })}</svg><div><b>${esc(m.name)}</b>, ${esc(speciesName(m))} Lv ${m.lvl}<br><small>${m.own ? 'Your pet · free' : `${esc(m.owner)}${m.npc ? '' : "'s champion"} · ${STUD_FEE} coins`}</small></div><button class="btn" data-breed="${i}" ${!m.own && S.coins < STUD_FEE ? 'disabled' : ''}>Breed</button></div>`).join('') || '<p>No partners found.</p>'}</div><div class="actions"><button class="btn alt" data-ui="back">Back</button></div></div>`;
    return;
  }
  if (b) { el.innerHTML = b.over ? `<div class="actions"><button class="btn" data-act="home">Back to the meadow</button></div>` : `<div class="actions"><button class="btn" data-move="strike">Strike</button><button class="btn" data-move="guard">Guard</button><button class="btn" data-move="power">${POW[powKey(p)][0]} (10 energy)</button>${p.stage >= 2 ? `<button class="btn" data-move="elder">${ELD[p.sp][0]} (20 energy)</button>` : ''}<button class="btn alt" data-act="forfeit">${b.blood ? 'Retreat' : 'Forfeit'}</button></div>`; return; }
  if (p.status === 'gone') { el.innerHTML = `<div class="actions"><button class="btn" data-act="search">Search for ${esc(p.name)} (${3 - p.searches} tries left)</button></div>`; return; }
  if (p.status !== 'alive') { const nx = S.roster.find(x => x.status !== 'dead'); el.innerHTML = `<div class="actions"><button class="btn" data-act="again">${nx ? 'Go to ' + esc(nx.name) : 'Hatch a new egg'}</button></div>`; return; }
  const m = [['Hunger', 'hunger', '#ffc83d'], ['Thirst', 'thirst', '#7fd0ff'], ['Mood', 'mood', '#ff8fb1'], ['Energy', 'energy', '#b9a4ff'], ['Health', 'health', '#6dbb5a'], ['Clean', 'clean', '#d9c6ea']];
  if (fresh) el.innerHTML = `<div class="meters" id="meters">${m.map(([n, k, c]) => `<span>${n}</span><div class="bar"><b id="m-${k}" style="background:${c}"></b></div><span id="v-${k}"></span>`).join('')}</div><div class="actions" id="acts"><button class="btn" data-ui="feed">Feed</button><button class="btn" data-act="water" id="waterb">Water</button><button class="btn" data-act="play">Play</button><button class="btn" data-act="clean">Clean</button><button class="btn" data-act="train">Train</button><button class="btn" data-act="spar">Spar</button><button class="btn" data-ui="forage">Forage</button><button class="btn" data-ui="arena">Arena</button><button class="btn risk" id="blood" data-ui="blood"></button><button class="btn alt" id="breedb" data-act="breedopen"></button><button class="btn alt" id="studb" data-act="stud" hidden></button><button class="btn" id="honorb" data-act="honor" hidden>Honor as a legend</button></div><p class="stat" id="stat"></p>`;
  for (const [, k, c] of m) { const v = Math.round(p[k]); $('m-' + k).style.width = v + '%'; $('m-' + k).style.background = v < 20 ? '#e5484d' : c; $('v-' + k).textContent = v; }
  $('waterb').textContent = `Water (${S.inv.Water || 0})`;
  $('blood').textContent = p.lvl >= BLOOD_LVL ? `Blood match (${deathRisk(p)}% death risk if lost)` : 'Blood match: unlocks at Lv 10'; $('blood').disabled = p.lvl < BLOOD_LVL || p.rest > 0;
  $('honorb').hidden = p.lvl < 50;
  $('breedb').textContent = p.lvl >= BREED_LVL ? (p.rest > 0 ? `Resting ${Math.ceil(p.rest / 60)}h` : 'Breed') : 'Breed: unlocks at Lv 20'; $('breedb').disabled = p.lvl < BREED_LVL || p.rest > 0;
  $('studb').hidden = p.lvl < BREED_LVL; $('studb').textContent = p.stud ? 'Open to other keepers: on' : 'Open to other keepers: off'; $('studb').dataset.on = p.stud ? '0' : '1';
  $('stat').textContent = [`Gen ${p.gen || 1} of the ${p.line || p.name} line`, p.wounds ? `${p.wounds} wound${p.wounds > 1 ? 's' : ''}` : '', p.rest > 0 ? `resting ${Math.ceil(p.rest / 60)}h` : '', p.ancestor ? `spirit of ${p.ancestor}` : ''].filter(Boolean).join(' · ');
}

function renderSide() {
  const p = S.pet, b = B();
  $('tools').hidden = !CFG.testTools;
  const st = x => x.status === 'alive' ? (x.rest > 0 ? 'resting' : x.wounds ? x.wounds + ' wound' + (x.wounds > 1 ? 's' : '') : 'well') : x.status === 'gone' ? 'ran away' : x.status;
  $('roster').innerHTML = `<h2>Your pets</h2><div class="facts" style="margin:0 0 12px"><div><small>Player level</small><strong>${plevel(S)}</strong></div><div><small>Pet slots</small><strong>${living(S).length} / ${slots(S)}</strong></div><div><small>Coins</small><strong>${S.coins}</strong></div></div><ul class="pets">${p ? `<li><span><b>${esc(p.name)}</b> · Lv ${p.lvl} · ${esc(st(p))}</span><small>Caring now</small></li>` : ''}${S.roster.map((x, i) => `<li><span><b>${esc(x.name)}</b> · Lv ${x.lvl} · ${esc(st(x))}</span><button class="btn alt" data-switch="${i}" ${b && !b.over ? 'disabled' : ''}>Care for</button></li>`).join('')}</ul><p class="note">More slots at player levels 10, 25 and 50. You level up by caring and battling.</p><h3 style="font-size:16px;margin-top:12px">Supplies</h3><p class="note" style="margin-top:2px">${FOODS.map(f => f + ' ' + (S.inv[f] || 0)).join(' · ')} · Water ${S.inv.Water || 0}</p><p class="note">Forage for more, claim daily supplies, or buy them in the shop.</p><div class="actions"><button class="btn" data-act="daily" ${S.claimed === today() ? 'disabled' : ''}>${S.claimed === today() ? 'Daily supplies claimed' : 'Claim daily supplies'}</button></div>`;
  const free = living(S).length < slots(S);
  if (!(document.activeElement && document.activeElement.id && document.activeElement.id.startsWith('egg-'))) $('nursery').innerHTML = `<h2>Nursery</h2>${S.eggs.length ? `<ul class="pets">${S.eggs.map((e, i) => `<li><span>Egg of ${esc(e.parents.join(' × '))}${e.gen > 1 ? ` · gen ${e.gen}` : ''}<br><small>${e.hatchIn > 0 ? `Hatches in ${Math.ceil(e.hatchIn / 60)}h · ${eggHints(e).map(esc).join(' ')}` : free ? 'Ready to hatch!' : 'Ready, needs a free slot'}</small></span>${eggSvg(e)}${e.hatchIn > 0 ? `<button class="btn alt" data-warm="${i}" ${S.coins >= 40 ? '' : 'disabled'}>Warm it: half the time (40 coins)</button>` : `<span class="row" style="flex:1 1 200px"><input id="egg-${i}" maxlength="20" placeholder="Name it" aria-label="Name for this egg"><button class="btn" data-hatchegg="${i}" ${free ? '' : 'disabled'}>Hatch</button></span>`}</li>`).join('')}</ul>` : '<p class="note">No eggs. Breed a level 20 pet, or buy a starter egg.</p>'}<div class="actions"><button class="btn alt" data-act="starter" ${S.coins >= 50 ? '' : 'disabled'}>Buy a starter egg (50 coins)</button></div>`;
  const q = S.q || { list: [] }, comm = S.comm || { mine: 0, claimed: [] }, tot = Math.min(CGOAL, Math.max(PANTRY, comm.mine)), pc = (tot / CGOAL) * 100;
  $('tasks').innerHTML = `<h2>Tasks</h2><ul class="pets">${q.list.map((x, i) => `<li><span><b>${QDEF[x.k][0]}</b> · ${x.n} / ${x.goal}<br><small>Reward: ${x.reward} coins</small></span><button class="btn" data-claimq="${i}" ${x.n >= x.goal && !x.claimed ? '' : 'disabled'}>${x.claimed ? 'Claimed' : 'Claim'}</button></li>`).join('')}</ul><p class="note">New tasks every day.</p>
  <h3 style="font-size:16px;margin-top:14px">Community goal: stock the pantry</h3><p class="note" style="margin-top:2px">Every keeper's foraging fills it. ${tot.toLocaleString()} of ${CGOAL.toLocaleString()} items this week. You added ${comm.mine}.</p><div class="bar" style="background:light-dark(#eadff1,#3a2c45);margin:8px 0"><b style="width:${pc}%;background:var(--leaf)"></b></div><div class="actions">${CMIL.map(([m, r, nd], i) => `<button class="btn alt" data-claimc="${i}" ${pc >= m && comm.mine >= nd && !comm.claimed.includes(i) ? '' : 'disabled'}>${m}%: ${comm.claimed.includes(i) ? 'claimed' : r + ' coins'}<br><small>you add ${nd}+</small></button>`).join('')}</div><p class="note">Resets weekly.</p>`;
  $('shop').innerHTML = `<h2>Shop</h2><ul class="pets">${Object.entries(SHOP).map(([k, [c, n, d]]) => `<li><span><b>${n}</b> · ${c} coins<br><small>${d}</small></span><button class="btn" data-buy="${k}" ${S.coins < c ? 'disabled' : ''}>Buy</button></li>`).join('')}</ul><p class="note">Items for a pet apply to the one you're caring for. Coin packs for real money are coming soon.</p>`;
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
  if (!PC().length) { const d = document.createElement('div'); d.className = 'note'; d.textContent = p ? `Say hello. ${p.name} will remember how you treat it.` : 'Hatch a pet to start talking.'; ch.appendChild(d); }
  if (atBottom) ch.scrollTop = ch.scrollHeight;
  const P = $('persona');
  if (!p) P.innerHTML = '<h2>Personality</h2><p class="note">Every pet starts the same. How you care for it decides who it becomes.</p>';
  else {
    const c = p.care, lean = c.fierce >= c.gentle && c.fierce >= c.wild ? 'fierce' : c.wild > c.gentle ? 'wild' : 'gentle', k = p.known || {};
    const ex = expr(p.genes, p.lvl), hid = [];
    const rows = Object.keys(GENES).map(g => { const v = ex[g], z = ex[g + 'Z'], [a, bb] = p.genes[g], other = a === v ? bb : a; if (other !== v && other !== 'none' && other !== 'plain') hid.push(other + ' ' + GLABEL[g].toLowerCase()); if (v === 'none' || v === 'plain') return ''; return `<li><time>${GLABEL[g]}</time><span>${v}${z === 0 ? ` · grows in at level ${UNL[g][0]}` : z < 1 ? ` · ${Math.round(z * 100)}% grown` : ''}</span></li>`; }).join('');
    P.innerHTML = `<h2>${esc(p.name)}'s personality</h2>
    <div class="trait"><span>Gentle</span><div class="track"><b style="left:${p.bold}%"></b></div><span>Bold</span></div>
    <div class="trait"><span>Calm</span><div class="track"><b style="left:${p.play}%"></b></div><span>Playful</span></div>
    <div class="trait"><span>Wary</span><div class="track"><b style="left:${p.trust}%"></b></div><span>Trusting</span></div>
    <div class="facts"><div><small>Level</small><strong>${p.lvl}</strong></div><div><small>XP to next</small><strong>${p.lvl >= 50 ? 'Max' : p.xp + ' / ' + need(p.lvl) + (p.lvl >= 15 ? ' (blood only)' : '')}</strong></div><div><small>Record</small><strong>${p.wins}–${p.losses}</strong></div><div><small>Element</small><strong>${EL[p.sp]}</strong></div><div><small>Role</small><strong>${ROLE[p.sp].n}</strong></div></div>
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
function render() { if (!S) return; renderScreen(); renderBelow(); renderSide(); }
const resetUi = () => { CONF = FOOD = REGPICK = BREED = ARENA = false; };

/* ---------------- input ---------------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act],[data-ui],[data-move],[data-pick],[data-breed],[data-hatchegg],[data-switch],[data-food],[data-buy],[data-claimq],[data-claimc],[data-warm],[data-region]');
  if (!t || !S) return;
  const d = t.dataset;
  if (d.pick) { pickSp = d.pick; document.querySelectorAll('.pick').forEach(x => x.setAttribute('aria-pressed', x.dataset.pick === pickSp)); return; }
  if (d.ui) {
    const u = d.ui; resetUi();
    if (u === 'feed') FOOD = true; else if (u === 'forage') REGPICK = true; else if (u === 'blood') CONF = true; else if (u === 'arena') ARENA = true;
    return renderBelow();
  }
  if (d.region) { resetUi(); return act('forage', { region: d.region }); }
  if (d.food) { resetUi(); return act('feed', { food: d.food }); }
  if (d.move) return act('move', { m: d.move });
  if (d.warm != null) return act('warm', { i: +d.warm });
  if (d.claimq != null) return act('claimQ', { i: +d.claimq });
  if (d.claimc != null) return act('claimC', { i: +d.claimc });
  if (d.buy) return act('buy', { item: d.buy });
  if (d.switch != null) { resetUi(); sceneKey = ''; return act('switch', { i: +d.switch }); }
  if (d.breed != null) { resetUi(); return act('breed', { i: +d.breed }); }
  if (d.hatchegg != null) { const i = +d.hatchegg; const name = ($('egg-' + i)?.value || '').trim(); document.activeElement?.blur?.(); sceneKey = ''; return act('hatchEgg', { i, name }); }
  const a = d.act;
  if (a === 'hatch') { sceneKey = ''; return act('hatch', { sp: pickSp, name: ($('petname')?.value || '').trim() }); }
  if (a === 'breedopen') { resetUi(); await act('breedopen'); if (S.offers) { BREED = true; renderBelow(); } return; }
  if (a === 'stud') return act('stud', { on: d.on === '1' });
  if (a === 'arena') { resetUi(); sceneKey = ''; return act('arena', { blood: d.blood === '1' }); }
  if (['fight', 'again', 'home', 'forfeit', 'honor', 'tlvl'].includes(a)) { resetUi(); sceneKey = ''; }
  return act(a);
});
$('chatform').addEventListener('submit', async e => {
  e.preventDefault();
  const t = $('say').value.trim(); if (!t || !S.pet) return;
  $('say').value = '';
  S.pet.chat = [...PC(), { r: 'you', t }, { r: 'pet', t: '…' }]; renderSide();
  try { await api('chat', { text: t }); } catch { S.pet.chat.splice(-2, 2); }
  renderSide();
});
$('fast').addEventListener('change', e => act('fast', { on: e.target.checked }));
$('signout').addEventListener('click', signOut);

/* install to home screen */
let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
$('installBtn').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').hidden = true; });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('afterbegin', '<p class="err" style="padding:20px">Kinorix could not reach its server. Refresh to try again.</p>'); });
