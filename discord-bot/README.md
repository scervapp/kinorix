# Kinorix Discord bot

A small bot that runs the Kinorix community server. It lives in its own folder and its own Railway service, separate from the game server.

What it does:

- **`/setup`** (admins only) builds the whole server: roles, categories, channels, read-only and staff-only permissions, safety settings, Community mode, AutoMod rules, the rules post with an "I'm 18+ and I agree" unlock button, ping-role buttons and the tournament guide. Run it again any time to add anything missing; it never deletes.
- **18+ gate:** new members only see the rules and announcements until they press the button, which gives them the Keeper role and welcomes them in #general.
- **Tournament feed:** every minute it reads the live tournament from the game's `game_kv` table (read-only; it writes only its own `discord_bot` row) and posts sign-up reminders (Monday, Friday, Saturday last call), each new entry, the bracket, "your round opens in 15 minutes", every result, fallen Kinos to #hall-of-legends, the title match and the weekly champion. It also creates a Discord Event for each weekend.
- **Commands for everyone:** `/play`, `/tournament`, `/champion`, `/legends`. For the team: `/announce` (posts to #announcements, optional News ping, auto-published to followers).
- Only the **Guilds** gateway intent, so no privileged intents need turning on.

## Variables (set on the host, never in git or chat)

| Name | What |
| --- | --- |
| `DISCORD_TOKEN` | Developer Portal > your app > Bot > Reset Token |
| `GAME_URL` | Link to the game (defaults to the Railway URL) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Same as the game server. Without them the bot still runs, with clock reminders only. |
| `DISCORD_GUILD_ID` | Optional, only if the bot is in more than one server |

## Run locally

```
cd discord-bot
npm install
DISCORD_TOKEN=... npm run dev
npm test
```

## Railway

New service from this repo, **Root Directory** `discord-bot` (it has its own Dockerfile). No domain or port needed. On Railway, reference the game's variables instead of copying them: `SUPABASE_URL=${{kinorix-server.SUPABASE_URL}}`.

Edit the layout and texts in `src/blueprint.ts`, then run `/setup` again.
