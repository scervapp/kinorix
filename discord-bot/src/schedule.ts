// US Eastern clock for the weekend tournament. Mirrors src/server/tournament.ts in the game
// (sign-ups Monday to Saturday noon, rounds Saturday and Sunday evenings, title match Sunday 8 PM).
const ET = 'America/New_York';
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: ET, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short' });

export function etParts(t: number) {
  const o: Record<string, string> = {};
  for (const p of fmt.formatToParts(new Date(t))) o[p.type] = p.value;
  return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour, mi: +o.minute, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday) };
}

/** UTC time of a US Eastern wall-clock time (handles daylight saving). */
export function etTime(y: number, mo: number, d: number, h = 0, mi = 0) {
  let t = Date.UTC(y, mo - 1, d, h + 5, mi);
  for (let i = 0; i < 2; i++) { const p = etParts(t); t += Date.UTC(y, mo - 1, d, h, mi) - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); }
  return t;
}

/** The tournament week containing `now` (Monday 00:00 ET to Sunday night), keyed by its Saturday. */
export function weekSchedule(now: number) {
  const p = etParts(now), back = (p.dow + 6) % 7;
  const mon = new Date(Date.UTC(p.y, p.mo - 1, p.d - back));
  const day = (n: number) => { const x = new Date(mon.getTime() + n * 864e5); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()] as const; };
  const [sy, sm, sd] = day(5), [uy, um, ud] = day(6), [my, mm, md] = day(0), [fy, fm, fd] = day(4);
  return {
    week: `${sy}-${String(sm).padStart(2, '0')}-${String(sd).padStart(2, '0')}`,
    open: etTime(my, mm, md), openNotice: etTime(my, mm, md, 12),
    friday: etTime(fy, fm, fd, 18), lastCall: etTime(sy, sm, sd, 10),
    close: etTime(sy, sm, sd, 12),
    satStart: etTime(sy, sm, sd, 19), title: etTime(uy, um, ud, 20), end: etTime(uy, um, ud, 21),
  };
}

/** Discord timestamp markup: shows in each reader's own time zone. */
export const ts = (t: number, style: 'f' | 'F' | 'R' | 't' | 'D' = 'f') => `<t:${Math.floor(t / 1000)}:${style}>`;
