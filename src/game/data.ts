// Static game data, ported from prototype v8. Shared by the server (rules) and the web client (display).

export type Sp = 'ember' | 'moss' | 'pud' | 'air';
export type Branch = 'gentle' | 'fierce' | 'wild';

export const SP: Record<Sp, { n: string; c: string[]; w: string[]; evo: Record<Branch, string>; evo2: Record<Branch, string>; blurb: string }> = {
  ember: { n: 'Emberkit', c: ['#f08a3c', '#c4561c', '#ffe2bf'], w: ['#8f5646', '#5c2f22', '#d2ab95'], evo: { gentle: 'Hearthfox', fierce: 'Blazefang', wild: 'Cinderwisp' }, evo2: { gentle: 'Sunhearth', fierce: 'Infernox', wild: 'Ashwraith' }, blurb: 'Fiery and curious. Quick to anger, quick to forgive.' },
  moss: { n: 'Mossling', c: ['#6dbb5a', '#3f8a36', '#e5f6cb'], w: ['#6f7d4a', '#434d2a', '#c9cfae'], evo: { gentle: 'Bloomkin', fierce: 'Thornback', wild: 'Rotroot' }, evo2: { gentle: 'Eldergrove', fierce: 'Bramblelord', wild: 'Blightmaw' }, blurb: 'Slow and patient. Loves sun, hates being rushed.' },
  pud: { n: 'Puddlepup', c: ['#4aa3df', '#2a6fa8', '#d9f0ff'], w: ['#557087', '#334657', '#b9c8d4'], evo: { gentle: 'Tidepaw', fierce: 'Riptide', wild: 'Murkhound' }, evo2: { gentle: 'Tidesage', fierce: 'Maelstrom', wild: 'Abyssal' }, blurb: 'Bouncy and loyal. Gets lonely fast.' },
  air: { n: 'Gustling', c: ['#b9c4ea', '#6f7fbf', '#f3f5ff'], w: ['#8d90a6', '#575b72', '#d3d5df'], evo: { gentle: 'Featherdown', fierce: 'Galetalon', wild: 'Stormwisp' }, evo2: { gentle: 'Skywarden', fierce: 'Tempestclaw', wild: 'Thunderhex' }, blurb: 'Quick and nosy. Glides first, asks questions later.' },
};
export const SPECIES = Object.keys(SP) as Sp[];
export const EL: Record<string, string> = { ember: 'Fire', moss: 'Grass', pud: 'Water', air: 'Air' };
export const BEATS: Record<string, string[]> = { ember: ['moss', 'air'], moss: ['pud'], pud: ['ember'], air: ['moss', 'pud'] };
export const adv = (a: string, d: string) => (BEATS[a] || []).includes(d);

export const ROLE: Record<string, { n: string; atk: number; def: number; hp: number; d: string }> = {
  ember: { n: 'Striker', atk: 1.2, def: 1.1, hp: 0.9, d: 'High attack, low defense and health. Hits 20% harder when the rival is under half health.' },
  moss: { n: 'Healer / tank', atk: 0.9, def: 0.95, hp: 1.15, d: 'Low attack, medium defense, high health. Regains a little health every turn.' },
  pud: { n: 'Defender', atk: 1.05, def: 0.85, hp: 1.08, d: 'Medium attack, high defense, medium health. Takes less damage from the first hit of each fight.' },
  air: { n: 'Evasive', atk: 1.05, def: 1.0, hp: 0.95, d: 'Fast and light, with low health. Wins speed ties, so its quick moves land first.' },
};

export const REG: Record<string, { n: string; home: Sp; lvl: number; risk: number; ol: number; food: string[]; water?: number; coin?: number; d: string }> = {
  hollow: { n: 'Mossy Hollow', home: 'moss', lvl: 1, risk: 0.2, ol: 0, food: ['Seeds', 'Berries'], d: 'Shady woods full of seeds and berries. Gentle wild Kinos.' },
  coast: { n: 'Tidepool Coast', home: 'pud', lvl: 5, risk: 0.25, ol: 1, food: ['Fish'], water: 1, d: 'Rock pools with fish and plenty of fresh water.' },
  bad: { n: 'Ember Badlands', home: 'ember', lvl: 10, risk: 0.35, ol: 2, food: ['Bugs'], coin: 1, d: 'Hot, cracked ground. Bugs and more coins, but tougher wild Kinos.' },
  cliffs: { n: 'Cloudtop Cliffs', home: 'air', lvl: 15, risk: 0.3, ol: 2, food: ['Berries', 'Bugs'], d: 'Windy ledges above the clouds. Berries, bugs and tough wild Kinos.' },
};

export const POW: Record<string, [string, string]> = {
  'ember:base': ['Flare Dash', 'A big fire hit that may burn for 2 turns.'],
  'ember:gentle': ['Warm Glow', 'Heals a third of its health and clears burns and poison.'],
  'ember:fierce': ['Inferno Fang', 'A huge hit that also hurts itself.'],
  'ember:wild': ['Ash Cloud', 'A random strong effect that can backfire.'],
  'moss:base': ['Root Bind', 'A small heal, and the rival may lose its next turn.'],
  'moss:gentle': ['Sunbloom', 'Heals a lot over the next 3 turns.'],
  'moss:fierce': ['Bramble Armor', 'For 3 turns, anyone who strikes it takes damage back.'],
  'moss:wild': ['Spore Rot', 'A light hit that adds a stacking poison.'],
  'pud:base': ['Tide Shield', 'Blocks most of the next hit and splashes back.'],
  'pud:gentle': ['Calm Waters', 'Both Kinos heal, and the bond grows.'],
  'pud:fierce': ['Undertow', 'Hits harder the weaker the rival is.'],
  'pud:wild': ['Murk', 'A light hit, and the rival will probably miss next turn.'],
  'air:base': ['Swoop', 'A quick hit, then it will probably dodge the next attack.'],
  'air:gentle': ['Updraft', 'Heals a fifth of its health and rides the wind out of reach.'],
  'air:fierce': ['Talon Dive', 'A steep dive for a huge hit. It cannot dodge next turn.'],
  'air:wild': ['Static Squall', 'A light hit that may stun the rival for a turn.'],
};
export const powKey = (c: { sp: string; stage: number; branch: string | null }) => c.sp + ':' + (c.stage ? c.branch : 'base');
export const ELD: Record<string, [string, string]> = {
  ember: ['Solar Flare', 'A massive fire blast that burns.'],
  moss: ['World Tree', 'Heals 40% and grows thorns.'],
  pud: ['Tsunami', 'A huge wave that may sweep the rival off its next turn.'],
  air: ['Cyclone', 'Two whirling hits, and it becomes very hard to hit.'],
};

export const RIVALS = ['Juniper', 'Rook', 'Biscuit', 'Ziggy', 'Clover', 'Nettle', 'Pocket', 'Sable'];
export const FOODS = ['Berries', 'Fish', 'Seeds', 'Bugs'];

export const QDEF: Record<string, [string, number]> = {
  feed: ['Feed your Kinos', 5], water: ['Give water', 4], play: ['Play together', 3], clean: ['Give a bath', 2], train: ['Train', 3],
  forage: ['Go foraging', 3], win: ['Win battles', 2], chat: ['Talk with a Kino', 3], fav: ['Serve a favorite food', 1], ranked: ['Win a ranked fight', 1],
};
export const WEEK = 7 * 864e5;
export const CGOAL = 50000;
/** Community pantry milestones: [percent, coin reward, items you must have added]. */
export const CMIL: [number, number, number][] = [[25, 20, 5], [50, 30, 10], [75, 50, 20], [100, 120, 30]];

export const SHOP: Record<string, [number, string, string]> = {
  food: [12, 'Food bundle', 'One of each food.'],
  water: [6, 'Water x3', 'Three servings of water.'],
  boost: [40, 'XP boost', 'Double XP for the next 5 battles or training sessions.'],
  drink: [20, 'Energy drink', 'Fills energy right now.'],
  salve: [60, 'Wound salve', 'Heals one wound, and halves the sleep of a knocked-out Kino.'],
  charm: [150, 'Guardian charm', 'Saves this Kino from death once in a weekend tournament. One per Kino every 30 days.'],
  slot: [300, 'Extra Kino slot', 'One more slot on top of the ones you earn. Limit one.'],
};

export const GENES: Record<string, Record<string, number>> = {
  pattern: { plain: 1, spots: 2, stripes: 3, scales: 2 },
  tail: { none: 1, fluffy: 3, fin: 3, spiked: 2, whip: 2 },
  wings: { none: 3, nubs: 1, feathered: 2, bat: 2 },
  horns: { none: 3, nubs: 2, curved: 1, antlers: 1 },
  crest: { none: 2, crest: 1 },
  breath: { none: 3, fire: 1, frost: 1, spore: 1, bubble: 1 },
};
/** Level a trait starts growing in, and level it is fully grown. */
export const UNL: Record<string, [number, number]> = { pattern: [2, 6], tail: [1, 1], horns: [3, 10], wings: [6, 14], crest: [8, 12], breath: [12, 15] };
export const GLABEL: Record<string, string> = { pattern: 'Pattern', tail: 'Tail', wings: 'Wings', horns: 'Horns', crest: 'Crest', breath: 'Breath' };

export const STUD_FEE = 100; // coins the requester pays to breed with another player's champion
export const STUD_REWARD = 60; // coins the champion's owner receives
export const FREE_CHAT_PER_DAY = 20;
export const BREED_LVL = 20, BLOOD_LVL = 10, SPAR_CAP = 15, MAX_LVL = 50;

export const need = (l: number) => 15 + l * 10 + (l >= 30 ? (l - 29) * 40 : 0);
export const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(a: T[]): T => a[(Math.random() * a.length) | 0];

/** Coin packs sold for real money through Stripe. [coins, price in US cents, name]. PLACEHOLDER prices: change freely. */
export const COIN_PACKS: Record<string, [number, number, string]> = {
  pouch: [200, 199, 'Pouch of coins'],
  bag: [550, 499, 'Bag of coins'],
  chest: [1200, 999, 'Chest of coins'],
  hoard: [2600, 1999, 'Hoard of coins'],
};
