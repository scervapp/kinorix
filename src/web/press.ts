// @ts-nocheck
// Instant feedback for every tap, before the server answers:
// - a .pressed class on pointerdown (iOS Safari skips :active on most taps, so CSS alone never showed it)
// - a short click sound and a haptic tick (navigator.vibrate on Android; the iOS 18+ switch trick on iPhone)
// - a busy shimmer on the tapped button while its action is waiting on the server
const SEL = 'button,.btn,.ibtn,.move,.tab,.hchip,.chip,[role=button],[data-act],[data-ui],[data-k],[data-keeper],[data-switch],[data-food],[data-drill],[data-region],[data-buy],[data-pack],[data-tab],label.chk';

const CSS = `
.pressed:not(:disabled){transform:scale(.94)!important;filter:brightness(1.18);transition:transform .06s ease-out,filter .06s ease-out!important}
.btn.pressed:not(:disabled){box-shadow:0 0 0 2px rgba(255,194,92,.55),0 0 18px rgba(255,154,31,.35)!important}
.tab.pressed{transform:scale(.88)!important}
.tapring{position:fixed;z-index:80;pointer-events:none;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;border:2px solid rgba(255,194,92,.9);animation:tapring .38s ease-out forwards}
@keyframes tapring{to{transform:scale(5.5);opacity:0;border-width:1px}}
.busy{position:relative;pointer-events:none}
.busy::after{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.28) 50%,transparent 70%) 0 0/250% 100%;animation:busy .8s linear infinite}
@keyframes busy{from{background-position:120% 0}to{background-position:-120% 0}}
html.waiting::before{content:'';position:fixed;left:0;right:0;top:0;height:3px;z-index:90;background:linear-gradient(90deg,transparent,var(--sun,#FFB23F),transparent) 0 0/40% 100% no-repeat;animation:wait 0.9s ease-in-out infinite}
@keyframes wait{from{background-position:-40% 0}to{background-position:140% 0}}
@media (prefers-reduced-motion:reduce){.tapring{display:none}.busy::after{animation:none;background:rgba(255,255,255,.12)}}
`;

let hapticLabel = null;
/** iPhone has no Vibration API. Since iOS 18, toggling a native switch gives a light haptic tick. */
function iosTick() {
  if (!hapticLabel) {
    const id = 'kx-haptic', inp = document.createElement('input'); inp.type = 'checkbox'; inp.id = id; inp.setAttribute('switch', ''); inp.tabIndex = -1; inp.setAttribute('aria-hidden', 'true');
    const lab = document.createElement('label'); lab.htmlFor = id; lab.setAttribute('aria-hidden', 'true');
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    box.append(inp, lab); document.body.appendChild(box); hapticLabel = lab;
  }
  hapticLabel.click();
}
const IOS = typeof navigator !== 'undefined' && /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function haptic(ok) { if (!ok) return; if (navigator.vibrate) { try { navigator.vibrate(8); } catch { /* ignore */ } } else if (IOS) iosTick(); }

let last = null;
export function init({ sound = () => {}, hapticsOn = () => true } = {}) {
  const s = document.createElement('style'); s.id = 'press-css'; s.textContent = CSS; document.head.appendChild(s);
  document.addEventListener('touchstart', () => {}, { passive: true }); // lets iOS run :active styles at all
  const clear = () => { if (last) { const el = last; last = null; setTimeout(() => el.classList.remove('pressed'), 90); } };
  document.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const t = e.target.closest?.(SEL); if (!t || t.disabled || t.getAttribute('aria-disabled') === 'true') return;
    if (t.closest('#kx-haptic') || t.htmlFor === 'kx-haptic') return;
    if (t.closest('.dr-arena')) return; // training mini games give their own hit feedback
    clear(); last = t; t.classList.add('pressed');
    const r = document.createElement('i'); r.className = 'tapring'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 420);
    sound(); haptic(hapticsOn());
  }, { passive: true, capture: true });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) document.addEventListener(ev, clear, { passive: true, capture: true });
}

/** While an action waits on the server (over 120 ms): a gold bar runs along the top, and the tapped button shimmers if it is still on screen. */
export function busy(el) {
  if (!el) el = document.body;
  const tm = setTimeout(() => { document.documentElement.classList.add('waiting'); if (el.isConnected) el.classList.add('busy'); }, 120);
  return () => { clearTimeout(tm); el.classList.remove('busy'); document.documentElement.classList.remove('waiting'); };
}
