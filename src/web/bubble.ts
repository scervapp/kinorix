// How a Kino talks on Home: not plain text. An animated emote (what it feels or wants) plus its voice.
// Its words only come through as the bond grows: at a low bond you hear creature sounds, then a few words,
// then everything. Learning to understand your Kino is a reward you can see. Narration (lines that name the
// Kino, like "Sparky evolved!") is shown in full as a caption.
import { ic } from './icons';

const RULES: [RegExp, string][] = [
  [/water|thirst|slurp|drink|licks the empty/i, 'water'],
  [/snack|food|tummy|hungry|\beat|munch|nom|crunch|chomp|bowl/i, 'feed'],
  [/feverish|shiver|sick|hurt|don't feel|ow\b|wound/i, 'heal'],
  [/itch|smell|swamp|clean|bath|scratch/i, 'clean'],
  [/yawn|sleep|zzz|tired|nap|snore/i, 'sleep'],
  [/grr|hiss|growl|mad|angry|snarl/i, 'anger'],
  [/sigh|still there|alone|miss you|sad|whimper|sniff/i, 'sad'],
  [/love|cuddle|purr|nuzzle|mama|happy|♥|❤/i, 'heart-full'],
  [/play|again|bounce|fun|yay|hehe|ball|zoom/i, 'play'],
  [/sparkle|much better|fresh/i, 'sig'],
];
const BABBLE: Record<string, string[]> = { ember: ['rrf', 'yip', 'rrr'], moss: ['mrm', 'hmm', 'mrrp'], pud: ['blub', 'pip', 'bloop'], air: ['kree', 'tik', 'wheee'] };
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);

export const UNDERSTAND_SOME = 35, UNDERSTAND_ALL = 65;

function babble(seg: string, sp: string) {
  const w = BABBLE[sp] || BABBLE.ember, n = Math.max(1, Math.min(3, Math.round(seg.split(/\s+/).length / 3)));
  const end = (seg.trim().match(/[?!…]+$/) || ['…'])[0];
  const out = Array.from({ length: n }, (_, i) => w[(seg.length + i) % w.length]).join(' ');
  return out[0].toUpperCase() + out.slice(1) + end;
}

/** Inner HTML for the Home bubble. */
export function bubbleHtml(text: string, p: any, emote?: string): string {
  const name = p?.name || '';
  if (!p || (name && text.includes(name)) || text.length > 90) return `<span class="kb-cap">${esc(text)}</span>`;
  const bond = Math.max(0, (p.trust ?? 50) - 5 * (p.resent || 0));
  const em = emote || (RULES.find(([rx]) => rx.test(text)) || [, 'think'])[1];
  // *actions* are what you see the Kino do, so they always show; speech between them is gated by bond.
  const parts = text.split(/(\*[^*]+\*)/).filter(s => s.trim()).map(s => {
    if (s.startsWith('*')) return `<i class="kb-act">${esc(s.slice(1, -1))}</i>`;
    if (bond >= UNDERSTAND_ALL) return `<span>${esc(s.trim())}</span>`;
    if (bond >= UNDERSTAND_SOME) { const w = s.trim().split(/\s+/); return `<span>${esc(w.slice(0, 2).join(' '))}</span>${w.length > 2 ? `<span class="kb-babble"> ${esc(babble(w.slice(2).join(' '), p.sp))}</span>` : ''}`; }
    return `<span class="kb-babble">${esc(babble(s, p.sp))}</span>`;
  });
  return `<span class="kb-emote">${ic(em)}</span><span class="kb-txt">${parts.join(' ')}</span>`;
}
