// Kinorix community bot. One process: slash commands, the rules/ping buttons, and the tournament feed.
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, Client, EmbedBuilder, Events, GatewayIntentBits, MessageFlags,
  PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember,
} from 'discord.js';
import { CH, ROLE } from './blueprint.js';
import { BTN, COLOR, findText, runSetup } from './setup.js';
import { initGame, gameConnected, getChampion, getHall, getTourney } from './game.js';
import { tick } from './feed.js';
import { ts, weekSchedule } from './schedule.js';

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.DISCORD_GUILD_ID;
const GAME_URL = process.env.GAME_URL || 'https://kinorix-server-production.up.railway.app';
if (!TOKEN) { console.error('DISCORD_TOKEN is not set. Add it in the host variables (Developer Portal > Bot > Reset Token).'); process.exit(1); }
console.log(`[kinorix-bot] game feed ${initGame(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY) ? 'connected' : 'off (no SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)'}`);

const admin = PermissionFlagsBits.Administrator, manage = PermissionFlagsBits.ManageGuild;
const COMMANDS = [
  new SlashCommandBuilder().setName('setup').setDescription('Build or repair the Kinorix server layout, roles, rules and AutoMod').setDefaultMemberPermissions(admin),
  new SlashCommandBuilder().setName('announce').setDescription('Post an official announcement').setDefaultMemberPermissions(manage)
    .addStringOption(o => o.setName('title').setDescription('Headline').setRequired(true).setMaxLength(200))
    .addStringOption(o => o.setName('text').setDescription('The message. Use \\n for a new line.').setRequired(true).setMaxLength(3500))
    .addBooleanOption(o => o.setName('ping').setDescription('Ping everyone who picked News Pings')),
  new SlashCommandBuilder().setName('play').setDescription('Get the link to play Kinorix'),
  new SlashCommandBuilder().setName('tournament').setDescription('This weekend\'s Ultimate Tournament: times, entries, champion'),
  new SlashCommandBuilder().setName('champion').setDescription('Who holds the Kinorix title right now'),
  new SlashCommandBuilder().setName('legends').setDescription('Recent tournament results from the Legend Hall'),
].map(c => c.toJSON());

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const pickGuild = () => (GUILD_ID ? client.guilds.cache.get(GUILD_ID) : client.guilds.cache.first());

async function register(g: Guild) {
  await g.commands.set(COMMANDS).then(() => console.log(`[kinorix-bot] commands registered in ${g.name}`)).catch(e => console.error('[commands]', e.message));
}

client.once(Events.ClientReady, async c => {
  console.log(`[kinorix-bot] online as ${c.user.tag} in ${c.guilds.cache.size} server(s)`);
  if (!c.guilds.cache.size) console.log('[kinorix-bot] not in any server yet: open your app\'s Installation page in the Developer Portal and use the install link.');
  for (const g of c.guilds.cache.values()) await register(g);
  const loop = async () => { const g = pickGuild(); if (g) await tick(g, GAME_URL).catch(e => console.error('[tick]', e.message)); };
  await loop();
  setInterval(loop, 60_000);
});
client.on(Events.GuildCreate, g => { console.log(`[kinorix-bot] added to ${g.name}. Run /setup there.`); return register(g); });

const embed = (title: string, text: string) => new EmbedBuilder().setTitle(title).setDescription(text).setColor(COLOR);
const playRow = () => new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setLabel('Play Kinorix').setStyle(ButtonStyle.Link).setURL(GAME_URL));

async function command(i: ChatInputCommandInteraction) {
  const g = i.guild!;
  switch (i.commandName) {
    case 'setup': {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const log = await runSetup(g, GAME_URL).catch(e => [`Setup stopped: ${e.message}. Is the bot's role at the top of Server Settings > Roles, with Administrator?`]);
      return i.editReply({ content: `**Kinorix setup done.**\n${log.map(l => `- ${l}`).join('\n')}`.slice(0, 1990) });
    }
    case 'announce': {
      const ch = findText(g, CH.announcements);
      if (!ch) return i.reply({ content: `No #${CH.announcements} channel. Run /setup first.`, flags: MessageFlags.Ephemeral });
      const ping = i.options.getBoolean('ping') ? g.roles.cache.find(r => r.name === ROLE.newsPing) : undefined;
      const m = await ch.send({ content: ping ? `<@&${ping.id}>` : undefined, allowedMentions: { roles: ping ? [ping.id] : [] }, embeds: [embed(i.options.getString('title', true), i.options.getString('text', true).replace(/\\n/g, '\n'))], components: [playRow()] });
      if (ch.type === ChannelType.GuildAnnouncement) await m.crosspost().catch(() => {});
      return i.reply({ content: `Posted in ${ch}.`, flags: MessageFlags.Ephemeral });
    }
    case 'play':
      return i.reply({ embeds: [embed('Play Kinorix', 'Raise a Kino with its own mind, fight, breed a bloodline. Free in your browser, works on phones.')], components: [playRow()] });
    case 'tournament': {
      const w = weekSchedule(Date.now());
      const T = gameConnected() ? await getTourney().catch(() => null) : null;
      const live = T && T.week === w.week ? T : null;
      const lines = [
        `**Sign-ups close:** ${ts(w.close, 'F')} (${ts(w.close, 'R')})`,
        live?.rounds.length ? `**Next round:** ${ts(live.sched.rounds.find(t => t > Date.now()) ?? live.sched.title, 'F')}` : `**Fights:** Saturday and Sunday evenings ET, title match ${ts(w.title, 'F')}`,
        live ? `**Status:** ${({ signup: 'taking entries', running: 'in progress', title: 'title match next', done: 'finished', cancelled: 'called off' })[live.status]} · **Entries:** ${live.entries.length}/${live.min} needed · **Prize pool:** ${live.pool} coins` : '',
        'Enter in the game under Fight: Lv20+ Kino, 150 coins. Defeat here is permanent.',
      ].filter(Boolean);
      return i.reply({ embeds: [embed('Ultimate Weekend Tournament', lines.join('\n'))], components: [playRow()] });
    }
    case 'champion': {
      const c = gameConnected() ? await getChampion().catch(() => null) : null;
      return i.reply({ embeds: [embed('Kinorix Champion', c ? `👑 **${c.name}** (Lv${c.lvl}), keeper **${c.keeper}**\n${c.streak} week${c.streak === 1 ? '' : 's'} on the throne, since the week of ${c.since}.` : 'The throne is empty. Win the Ultimate Weekend Tournament to claim it.')] });
    }
    case 'legends': {
      const h = gameConnected() ? await getHall().catch(() => []) : [];
      return i.reply({ embeds: [embed('Legend Hall', h.length ? h.slice(0, 8).map(r => `**${r.week}** (${r.entries} entries): ${r.note}`).join('\n') : 'No tournaments recorded yet. Be the first legend.')] });
    }
  }
}

async function toggle(member: GuildMember, roleName: string) {
  const role = member.guild.roles.cache.find(r => r.name === roleName);
  if (!role) return 'That role is missing. Ask the team to run /setup.';
  if (member.roles.cache.has(role.id)) { await member.roles.remove(role); return `${roleName} off.`; }
  await member.roles.add(role); return `${roleName} on.`;
}

client.on(Events.InteractionCreate, async i => {
  try {
    if (i.isChatInputCommand()) return await command(i);
    if (!i.isButton() || !i.inCachedGuild()) return;
    const member = i.member;
    if (i.customId === BTN.accept) {
      const keeper = i.guild.roles.cache.find(r => r.name === ROLE.keeper);
      if (!keeper) return await i.reply({ content: 'Setup is not finished yet. Ask the team to run /setup.', flags: MessageFlags.Ephemeral });
      if (member.roles.cache.has(keeper.id)) return await i.reply({ content: 'You already have access. Head to #general.', flags: MessageFlags.Ephemeral });
      await member.roles.add(keeper);
      const general = findText(i.guild, CH.general), roles = findText(i.guild, CH.roles);
      await general?.send({ content: `Welcome to Kinorix, ${member}! Grab your pings in ${roles ?? '#get-roles'} and show us your Kinos.`, allowedMentions: { users: [member.id] } }).catch(() => {});
      return await i.reply({ content: `You're in. Pick your pings in ${roles ?? '#get-roles'}, then say hi in ${general ?? '#general'}.`, flags: MessageFlags.Ephemeral });
    }
    if (i.customId === BTN.tourney) return await i.reply({ content: await toggle(member, ROLE.tourneyPing), flags: MessageFlags.Ephemeral });
    if (i.customId === BTN.news) return await i.reply({ content: await toggle(member, ROLE.newsPing), flags: MessageFlags.Ephemeral });
  } catch (e) {
    console.error('[interaction]', (e as Error).message);
    if (i.isRepliable() && !i.replied && !i.deferred) await i.reply({ content: 'Something went wrong. The team has been told.', flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

client.login(TOKEN);
