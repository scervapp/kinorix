// Kino color genes: which colors exist, how a Kino's two alleles show, and its own small shade.

const pick = <T>(a: T[]): T => a[(Math.random() * a.length) | 0];

/** Color genes: every Kino carries two color alleles (genes.pal). The stronger one shows; ties go to the first.
 *  Shiny colors only appear through rare mutations, are dominant, and pass to about half of the eggs. */
export const COLORS: Record<string, { d: number; n: string; f: string; shiny?: boolean }> = {
  natural: { d: 3, n: 'Natural', f: '' },
  warm: { d: 2, n: 'Sunwarm', f: 'hue-rotate(-14deg) saturate(1.15)' },
  cool: { d: 2, n: 'Frostcool', f: 'hue-rotate(16deg) saturate(.95)' },
  dusk: { d: 1, n: 'Dusk', f: 'hue-rotate(34deg) saturate(.9)' },
  pale: { d: 1, n: 'Pale', f: 'saturate(.62) brightness(1.04)' },
  ink: { d: 1, n: 'Ink', f: 'saturate(1.15) brightness(.9) contrast(1.08)' },
  // shiny colors are bold hue shifts that keep the grey studio grey, so the Kino still sits in the same room
  solar: { d: 4, n: 'Solar', f: 'hue-rotate(40deg) saturate(1.25)', shiny: true },
  prism: { d: 4, n: 'Prism', f: 'hue-rotate(150deg) saturate(1.05)', shiny: true },
  eclipse: { d: 4, n: 'Eclipse', f: 'hue-rotate(250deg) saturate(1.1)', shiny: true },
  ghost: { d: 4, n: 'Ghost', f: 'grayscale(.85) contrast(1.05)', shiny: true },
};
export const NORMAL_COLORS = Object.keys(COLORS).filter(c => !COLORS[c].shiny), SHINY_COLORS = Object.keys(COLORS).filter(c => COLORS[c].shiny);
/** Small stable number from a string (FNV-1a), for per-Kino variation that never changes. */
export function seedOf(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function pickColor(rare = 0.01) { return Math.random() < rare ? pick(SHINY_COLORS) : pick(NORMAL_COLORS); }
/** A Kino's two color alleles. Kinos born before color genes get a pair fixed by their id, never shiny. */
export function palOf(k: any): [string, string] {
  const g = k?.genes?.pal;
  if (Array.isArray(g) && COLORS[g[0]] && COLORS[g[1]]) return g as [string, string];
  const h = seedOf(String(k?.id || k?.name || '') + (k?.sp || ''));
  return [NORMAL_COLORS[h % NORMAL_COLORS.length], NORMAL_COLORS[(h >>> 8) % NORMAL_COLORS.length]];
}
/** What a Kino's color genes look like: the CSS filter for its art, the color's name, and its shiny glow. */
export function kinoColor(k: any) {
  const [a, b] = palOf(k), c = COLORS[a].d >= COLORS[b].d ? a : b, C = COLORS[c];
  // each Kino also gets its own small shade, so two Kinos with the same color still differ a little
  const h = seedOf(String(k?.id || k?.name || '') + 'shade'), hue = ((h % 17) - 8), lit = 1 + (((h >>> 5) % 7) - 3) / 100;
  const f = [C.f, hue ? `hue-rotate(${hue}deg)` : '', lit !== 1 ? `brightness(${lit.toFixed(2)})` : ''].filter(Boolean).join(' ');
  return { color: c, name: C.n, shiny: !!C.shiny, filter: f, alleles: [a, b] as [string, string] };
}
