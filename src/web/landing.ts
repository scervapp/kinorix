// First screen for new visitors: show the game before asking for anything.
// One "Play now" tap signs in as a guest (hCaptcha runs invisibly, and only asks for a puzzle if it
// is suspicious), then the existing one-step setup asks for the birth month and year (13+).
// Returning players use "I already have an account" for the email sign-in screen.
/* eslint-disable @typescript-eslint/no-explicit-any */

interface Deps {
  sb: () => any;
  cfg: () => any;
  start: () => void;
  signIn: (msg?: string) => void;
  toast: (t: string) => void;
  setToken: (t: string) => void;
}

// Hatchling, then its level 50 form, for each kind. These clips and stills are the ones the game plays.
const SHOWCASE: [string, string][] = [
  ['ember-base-1', 'Lv 1 hatchling'], ['ember-gentle-50', 'Lv 50 gentle'],
  ['pud-base-1', 'Lv 1 hatchling'], ['pud-wild-50', 'Lv 50 wild'],
  ['moss-base-1', 'Lv 1 hatchling'], ['moss-fierce-50', 'Lv 50 fierce'],
  ['air-base-1', 'Lv 1 hatchling'], ['air-gentle-50', 'Lv 50 gentle'],
];
const GROW = ['ember-base-1', 'ember-fierce-5', 'ember-fierce-15', 'ember-fierce-30', 'ember-fierce-50'];
const GROW_LV = [1, 5, 15, 30, 50];

const CSS = `
.gate.land{max-width:560px;padding:0;overflow:hidden;background:#0B0D10;border:1px solid var(--line)}
@media(max-width:560px){.gate.land{margin:0;border:0;border-radius:0;min-height:100vh}}
.land-hero{position:relative;aspect-ratio:16/10;background:#0B0D10 center/cover no-repeat}
.land-hero video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:opacity .6s}
.land-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,13,16,0) 45%,#0B0D10 100%);pointer-events:none}
.land-tag{position:absolute;right:12px;top:12px;z-index:2;font:600 12px var(--disp);letter-spacing:.08em;text-transform:uppercase;color:#EDEFF2;background:rgba(0,0,0,.45);padding:4px 10px;border-radius:999px}
.land-body{padding:0 20px 24px;margin-top:-34px;position:relative;z-index:2}
.gate.land h1{font:800 40px var(--disp);letter-spacing:.14em;margin:0 0 6px;text-align:center}
.land-sub{text-align:center;color:#EDEFF2!important;font-size:17px;margin:0 0 18px}
.land-play{width:100%;min-height:58px!important;font-size:19px!important;font-family:var(--disp)!important;letter-spacing:.04em}
.land-small{text-align:center;font-size:13px;margin:10px 0 0}
.land h2{margin:28px 0 12px;text-align:center}
.land-grow{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.land-grow figure{margin:0;text-align:center}
.land-grow img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;background:#15181D}
.land-grow figcaption{font:600 12px var(--disp);color:var(--muted);margin-top:4px}
.land-feats{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.land-feats div{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px}
.land-feats b{display:block;font:700 15px var(--disp);color:var(--sun);margin-bottom:2px}
.land-feats span{font-size:13px;color:var(--muted)}
.land-shots{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.land-shots img{width:100%;border-radius:16px;border:1px solid var(--line2)}
.land-shots figcaption{text-align:center;font-size:12px;color:var(--muted);margin-top:4px}
.land-shots figure{margin:0}
.land-foot{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;margin-top:18px;font-size:13px}
.land-foot button{background:none;border:0;color:var(--sun);font:inherit;text-decoration:underline;cursor:pointer;padding:6px}
`;

let deps: Deps;
let captchaId: any = null, captchaReady: Promise<void> | null = null;
let timer: any = 0;

export function init(d: Deps) { deps = d; }

function loadCaptcha(): Promise<void> {
  return captchaReady ||= new Promise(res => {
    const w = window as any;
    if (w.hcaptcha) return res();
    w.__hcaptchaReady = res;
    const sc = document.createElement('script');
    sc.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&onload=__hcaptchaReady'; sc.async = true;
    document.head.appendChild(sc);
  });
}

/** A fresh hCaptcha token without a checkbox. Shows a puzzle only when hCaptcha wants one. */
async function captchaToken(): Promise<string | undefined> {
  const key = deps.cfg().hcaptchaSiteKey; if (!key) return undefined;
  await loadCaptcha();
  const h = (window as any).hcaptcha;
  if (captchaId == null) captchaId = h.render('landcap', { sitekey: key, size: 'invisible' });
  else h.reset(captchaId);
  const r = await h.execute(captchaId, { async: true });
  return r?.response;
}

export function show() {
  const g = document.getElementById('gate')!; const game = document.getElementById('game')!;
  game.hidden = true; g.hidden = false; g.className = 'gate land';
  if (!document.getElementById('landcss')) { const st = document.createElement('style'); st.id = 'landcss'; st.textContent = CSS; document.head.appendChild(st); }
  const [f0] = SHOWCASE[0];
  g.innerHTML = `
  <div class="land-hero" style="background-image:url(/art/kino2/${f0}.webp)">
    <video muted playsinline autoplay loop preload="auto" poster="/art/kino2/${f0}.webp" src="/art/clips/${f0}-idle.mp4"></video>
    <video muted playsinline loop preload="none" style="opacity:0"></video>
    <span class="land-tag" id="landtag">${SHOWCASE[0][1]}</span>
  </div>
  <div class="land-body">
    <h1>Kinorix</h1>
    <p class="land-sub">Hatch a creature. Raise it your way. Battle other players.</p>
    <button class="btn land-play" data-land="play">Play now, free</button>
    <p class="note land-small">No download, works on your phone. One quick age check (13+) and your egg hatches.</p>
    <div id="landcap"></div>

    <h2>How you raise it shapes what it becomes</h2>
    <div class="land-grow">${GROW.map((f, i) => `<figure><img src="/art/kino2/${f}.webp" alt="Level ${GROW_LV[i]}" loading="lazy"><figcaption>Lv ${GROW_LV[i]}</figcaption></figure>`).join('')}</div>

    <h2>What you do</h2>
    <div class="land-feats">
      <div><b>Care</b><span>Feed, water, play and clean. Your Kino remembers how you treat it.</span></div>
      <div><b>Train</b><span>Three quick mini games level it up and grow its stats.</span></div>
      <div><b>Fight</b><span>Read your rival, pick your move, land the finisher. Spar or go ranked.</span></div>
      <div><b>Breed</b><span>Pass on genes and colors. Chase rare shiny mutations.</span></div>
    </div>

    <h2>In the game</h2>
    <div class="land-shots">
      <figure><img src="/art/landing/home.webp" alt="A Kino on the home screen with care buttons" loading="lazy"><figcaption>Your Kino's home</figcaption></figure>
      <figure><img src="/art/landing/fight.webp" alt="A fight between a fire Kino and an air Kino" loading="lazy"><figcaption>A spar against another Kino</figcaption></figure>
    </div>

    <div style="margin-top:22px"><button class="btn land-play" data-land="play">Play now, free</button></div>
    <div class="land-foot">
      <button data-land="signin">I already have an account</button>
      <a href="https://discord.gg/FWtSCGftmx" target="_blank" rel="noopener">Discord</a>
      <a href="/terms.html" target="_blank">Terms</a>
      <a href="/privacy.html" target="_blank">Privacy</a>
    </div>
  </div>`;
  g.querySelectorAll('[data-land]').forEach(b => b.addEventListener('click', () => onClick((b as HTMLElement).dataset.land!, b as HTMLButtonElement)));
  cycle(g);
}

function cycle(g: HTMLElement) {
  clearInterval(timer);
  const vids = g.querySelectorAll('video'), tag = g.querySelector('#landtag');
  let i = 0, front = 0;
  timer = setInterval(() => {
    if (!g.classList.contains('land') || g.hidden) return clearInterval(timer);
    i = (i + 1) % SHOWCASE.length;
    const [f, label] = SHOWCASE[i], next = vids[1 - front] as HTMLVideoElement, cur = vids[front] as HTMLVideoElement;
    next.poster = `/art/kino2/${f}.webp`; next.src = `/art/clips/${f}-idle.mp4`;
    next.play().catch(() => {});
    next.style.opacity = '1'; cur.style.opacity = '0'; front = 1 - front;
    if (tag) tag.textContent = label;
  }, 3600);
}

let busy = false;
async function onClick(k: string, btn: HTMLButtonElement) {
  if (k === 'signin') { clearInterval(timer); document.getElementById('gate')!.className = 'gate'; return deps.signIn(); }
  if (k !== 'play' || busy) return;
  busy = true; const txt = btn.textContent; btn.disabled = true; btn.textContent = 'Getting your egg ready…';
  try {
    const sb = deps.sb();
    let t: string | undefined;
    try { t = await captchaToken(); } catch (e: any) {
      if (/challenge-closed/.test(String(e?.message || e))) throw e;
      // Invisible check couldn't run (blocked script, old browser): fall back to the sign-in screen's checkbox.
      clearInterval(timer); document.getElementById('gate')!.className = 'gate';
      return deps.signIn('Tick the box below to show you are a person, then tap Play now as a guest.');
    }
    const { data, error } = await sb.auth.signInAnonymously({ options: { captchaToken: t } });
    if (error) throw error;
    clearInterval(timer); document.getElementById('gate')!.className = 'gate';
    deps.setToken(data.session.access_token); deps.start();
  } catch (e: any) {
    deps.toast(e?.message && !/challenge-closed/.test(e.message) ? `Couldn't start: ${e.message}` : 'Tap Play now to try again.');
  } finally { busy = false; btn.disabled = false; btn.textContent = txt; }
}
