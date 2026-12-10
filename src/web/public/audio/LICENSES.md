# Kinorix audio licenses

Every audio file shipped in this folder must have a row here before it is merged.
Only use sources whose license covers a commercial game sold with in-app purchases.

| File | Source (tool, pack or author) | License / plan | Date made or bought | Prompt or original file name |
| --- | --- | --- | --- | --- |

## Keys `index.json` understands

- `sfx`: lists of files per effect. Effects: tap, lock, error, feed, water, play, clean, train, forage, coin, buy,
  levelup, evolve, hatch, fightStart, tick, tickLast, whoosh, hit, hitBig, dodge, block, shatter, heal, burn, poison,
  zap, splash, counter, counterBig, beat, heart, win, lose, ko, ranAway, legend, bell, plus `sig-<kind>` and
  `elder-<kind>` for each Kino kind (ember, moss, pud, air). Several files per effect = random variant each play.
- `voice`: `{ "<kind>": { "chat": [], "happy": [], "sad": [], "hurt": [], "grr": [] } }`. Missing moods use `chat`.
  Recorded at the young size; hatchlings play slightly higher, elders lower.
- `music`: one seamless loop per scene: home, battle, tourney, grave.
- `heat`: drum loop layered over battle/tourney music from turn 6 (Sudden Heat). Same tempo as the fight tracks.

Anything without a file keeps using the synthesized sound in `src/web/audio.ts`.
Format: AAC `.m4a` (plays on iPhone Safari), mono 64 kbps for effects/voices, stereo 96 kbps for music.
