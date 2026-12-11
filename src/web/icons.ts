// One stroke icon set for the whole interface (24px grid, 1.8px line, round caps), so nothing on screen is an emoji.
// ic(name) gives inline SVG that takes the text colour; tints come from CSS (.i-feed, .i-fire ...).
// iconize(root) swaps any emoji left in game text (tips, hearts, labels) for the matching icon, and keeps doing so as the screen changes.

const P: Record<string, string> = {
  feed: 'M3 12h18M5 12a7 7 0 0 0 14 0M9 8.5c0-2 1.2-3.5 3-3.5s3 1.5 3 3.5',
  water: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11zM9.5 14.5a2.5 2.5 0 0 0 2 2.2',
  play: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.6 9.5c5.5 2 11.3 2 16.8 0M3.6 14.5c5.5-2 11.3-2 16.8 0',
  clean: 'M8.5 20a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM17 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  train: 'M3 9.5v5M6 7v10M18 7v10M21 9.5v5M6 12h12',
  spar: 'M12 20.5c2.8 0 5-1.8 5-4.1S14.8 12 12 12s-5 2-5 4.4 2.2 4.1 5 4.1zM5.5 11.5a2 2.3 0 1 0 0-.1M9.5 7.5a2 2.3 0 1 0 0-.1M14.5 7.5a2 2.3 0 1 0 0-.1M18.5 11.5a2 2.3 0 1 0 0-.1',
  forage: 'M4 20c8 0 14-6 16-16C10 6 4 12 4 20zM4 20l8-8',
  ranked: 'M4 4l9 9M4 4h4M4 4v4M20 4l-9 9M20 4h-4M20 4v4M7.5 16.5L4 20M16.5 16.5L20 20M9 15l-2 2M15 15l2 2',
  quick: 'M13 2L4 14h7l-1 8 9-12h-7z',
  heavy: 'M12 2l2.2 5.8L20 6l-2.6 5.4L22 15l-6 .6L15 22l-3-4.6L9 22l-1-6.4L2 15l4.6-3.6L4 6l5.8 1.8z',
  feint: 'M20 12a8 8 0 1 1-3-6.2M20 4v4h-4M12 12a3 3 0 1 0 3 3',
  guard: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  dodge: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8',
  sig: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5zM5 19h14',
  fire: 'M12 2c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-3 2-4.5 3-6.5 1 1.5 2 2 3 2 0-2 0-4.5 0-6.5z',
  sword: 'M14.5 3H21v6.5L10 20.5 3.5 14zM7 17l-3 3M5.5 12.5l6 6',
  heart: 'M12 20.5S3 15 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 6-9 11.5-9 11.5z',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v10M9.2 9.5h4.3a1.7 1.7 0 0 1 0 3.5h-3a1.7 1.7 0 0 0 0 3.5h4.3',
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  fight: 'M4 4l9 9M20 4l-9 9M7.5 16.5L4 20M16.5 16.5L20 20',
  kinos: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13.5 15.3c.8-.2 1.6-.3 2.5-.3 3 0 5.5 2 5.5 5',
  talk: 'M4 5h16v11H9.5L4 20.5z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7S10.5 3 8 3.5 7 7 12 7zM12 7s1.5-4 4-3.5S17 7 12 7',
  addfriend: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5M19 8v6M16 11h6',
  link: 'M10 14a4 4 0 0 0 5.7 0l3.6-3.6a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0l-3.6 3.6a4 4 0 0 0 5.7 5.7L12 17.7',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9 18h6',
  grave: 'M6 21V10a6 6 0 0 1 12 0v11zM4 21h16M12 9v6M9.5 11.5h5',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  dna: 'M7 3c0 6 10 6 10 12s-10 0-10 6M17 3c0 6-10 6-10 12s10 0 10 6M8 6.5h8M8 17.5h8',
  heal: 'M4.5 13.5l9-9a3.5 3.5 0 0 1 5 5l-9 9a3.5 3.5 0 0 1-5-5zM9 9l6 6M11 12h.01M13 10h.01',
  sleep: 'M4 6h6l-6 7h6M13 12h5l-5 6h5',
  gasp: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8.5 9h.01M15.5 9h.01',
  check: 'M4 12.5l5 5L20 6.5',
  warn: 'M12 3L2 20h20zM12 9.5v5M12 17.5h.01',
  close: 'M6 6l12 12M18 6L6 18',
  skull: 'M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v3h9v-3c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8zM9 13h.01M15 13h.01M10 20v-2M14 20v-2',
  ladder: 'M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  share: 'M4 12v7h16v-7M12 3v12M7.5 7.5L12 3l4.5 4.5',
  star: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.3 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z',
  sad: 'M12 3s5 6.5 5 10a5 5 0 0 1-10 0c0-3.5 5-10 5-10z',
  anger: 'M4 9h4V4M20 9h-4V4M4 15h4v5M20 15h-4v5',
  think: 'M12 3a9 9 0 0 0-9 9c0 1.8.5 3.4 1.4 4.8L3 21l4.4-1.3A9 9 0 1 0 12 3zM8 12h.01M12 12h.01M16 12h.01',
  sprout: 'M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 14c0-4 3-6 7-6 0 4-3 6-7 6z',
  tree: 'M12 21v-6M12 3l6 8h-3l4 5H5l4-5H6z',
  ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10',
  arena: 'M3 9c0-2 4-4 9-4s9 2 9 4v6c0 2-4 4-9 4s-9-2-9-4zM3 9c0 2 4 4 9 4s9-2 9-4M7 12.5v5M12 13v6M17 12.5v5',
  bond: 'M9 18.5S3 15 3 10.5A3.5 3.5 0 0 1 9 8a3.5 3.5 0 0 1 6 2.5M16 21s-5-3-5-6.5a2.6 2.6 0 0 1 5-1 2.6 2.6 0 0 1 5 1C21 18 16 21 16 21z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  torch: 'M9 10h6l-1.5 11h-3zM12 2c1 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z',
  candle: 'M9 10h6v11H9zM12 2c1 1.5 2 2.5 2 4a2 2 0 0 1-4 0c0-1.5 1-2.5 2-4z',
  tools: 'M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 1 5-5L19 6l-1 1zM4 4l5 5',
  plus: 'M12 5v14M5 12h14',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  swap: 'M4 8h13l-3-3M20 16H7l3 3',
  egg: 'M12 3c-4 0-7 6-7 10.5a7 7 0 0 0 14 0C19 9 16 3 12 3z',
  medal: 'M8 3l4 6 4-6M12 21a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM12 13l1 2 2 .3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1L9 15.3l2-.3z',
};
const FILLED = new Set(['heart-full']);

export function ic(name: string, cls = ''): string {
  const full = name === 'heart-full', d = P[full ? 'heart' : name] || P.star;
  return `<svg class="i i-${name}${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"${FILLED.has(name) ? ' data-fill' : ''}><path d="${d}"/></svg>`;
}

// Emoji the game text still uses -> icon. Variation selectors and joiners are stripped first.
const EMOJI: [string, string][] = [
  ['❤', 'heart-full'], ['♥', 'heart-full'], ['🤍', 'heart'], ['🔥', 'fire'], ['⚡', 'bolt'], ['🛡', 'guard'], ['🌀', 'feint'],
  ['😮‍💨', 'gasp'], ['💨', 'dodge'], ['💥', 'heavy'], ['👑', 'crown'], ['✨', 'sig'], ['🗡', 'sword'], ['🪦', 'grave'], ['🏆', 'trophy'],
  ['✔', 'check'], ['⚠', 'warn'], ['🪜', 'ladder'], ['🩹', 'heal'], ['🧬', 'dna'], ['😴', 'sleep'], ['😮', 'gasp'], ['📸', 'camera'],
  ['✕', 'close'], ['☠', 'skull'], ['⚔', 'fight'], ['🌟', 'star'], ['★', 'star'], ['🌱', 'sprout'], ['🌳', 'tree'], ['🌿', 'forage'],
  ['🎟', 'ticket'], ['🏟', 'arena'], ['💞', 'bond'], ['📅', 'calendar'], ['🗓', 'calendar'], ['🔦', 'torch'], ['🕯', 'candle'], ['🛠', 'tools'], ['🥚', 'egg'], ['🎖', 'medal'],
];
const RX = new RegExp('(' + EMOJI.map(([e]) => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')️?', 'g');
const MAP = Object.fromEntries(EMOJI);

function swapText(node: Text) {
  const t = node.nodeValue || '';
  if (!RX.test(t)) return; RX.lastIndex = 0;
  const parent = node.parentNode as Element | null;
  if (!parent || /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|TITLE)$/.test(parent.nodeName) || parent.closest('svg, [contenteditable]')) return;
  const span = document.createElement('span'); span.className = 'ico-run';
  span.innerHTML = t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' } as any)[c]).replace(RX, (_m, e) => ic(MAP[e] || 'star', 'inl'));
  parent.replaceChild(span, node);
}
function walk(root: Node) {
  if (root.nodeType === 3) return swapText(root as Text);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list: Text[] = [];
  for (let n = it.nextNode(); n; n = it.nextNode()) list.push(n as Text);
  list.forEach(swapText);
}
export function iconize(root: HTMLElement) {
  walk(root);
  new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') swapText(m.target as Text); else m.addedNodes.forEach(walk); } })
    .observe(root, { childList: true, subtree: true, characterData: true });
}
