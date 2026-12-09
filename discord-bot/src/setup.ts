// /setup: builds (or repairs) the whole server from blueprint.ts. Safe to run again; it never deletes anything.
import {
  ActionRowBuilder, AutoModerationActionType, AutoModerationRuleEventType, AutoModerationRuleKeywordPresetType,
  AutoModerationRuleTriggerType, ButtonBuilder, ButtonStyle, CategoryChannel, ChannelType, EmbedBuilder, ForumChannel,
  Guild, GuildDefaultMessageNotifications, GuildExplicitContentFilter, GuildFeature, GuildVerificationLevel,
  PermissionFlagsBits as P, Role, TextChannel, NewsChannel, type OverwriteResolvable, type GuildBasedChannel,
} from 'discord.js';
import { CH, LAYOUT, ROLE, ROLES, RULES, RULES_TITLE, ROLES_TEXT, ROLES_TITLE, TOURNEY_TEXT, TOURNEY_TITLE, type ChanSpec, type Who } from './blueprint.js';

export const BTN = { accept: 'kx:accept', tourney: 'kx:role:tourney', news: 'kx:role:news' } as const;
export const COLOR = 0xf2a93b;

const findRole = (g: Guild, name: string) => g.roles.cache.find(r => r.name === name);
export const findText = (g: Guild, name: string) =>
  g.channels.cache.find(c => c.name === name && (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement)) as TextChannel | NewsChannel | undefined;

function overwrites(g: Guild, who: Who, readOnly: boolean, roles: Record<string, Role>): OverwriteResolvable[] {
  const me = g.members.me!.id, everyone = g.roles.everyone.id;
  const staff = [roles[ROLE.team], roles[ROLE.mod]].filter(Boolean).map(r => ({ id: r.id, allow: [P.ViewChannel, P.SendMessages, P.ManageMessages] }));
  const bot = { id: me, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ManageMessages, P.ManageThreads] };
  const noTalk = readOnly ? [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads, P.SendMessagesInThreads] : [];
  if (who === 'team') return [{ id: everyone, deny: [P.ViewChannel] }, ...staff, bot];
  if (who === 'everyone') return [{ id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory], deny: noTalk }, ...staff, bot];
  // keepers: hidden until the member accepts the rules and gets the Keeper role
  return [{ id: everyone, deny: [P.ViewChannel] }, { id: roles[ROLE.keeper].id, allow: [P.ViewChannel, P.ReadMessageHistory], deny: noTalk }, ...staff, bot];
}

async function ensureChannel(g: Guild, parent: CategoryChannel, spec: ChanSpec, ow: OverwriteResolvable[], community: boolean, log: string[]) {
  const existing = g.channels.cache.find(c => c.name === spec.name && c.type !== ChannelType.GuildCategory && c.type !== ChannelType.GuildVoice);
  if (existing && existing.parentId !== parent.id && 'edit' in existing) {
    // e.g. the #general Discord makes for every new server: move it into our layout with our permissions
    await (existing as TextChannel).edit({ parent: parent.id, topic: spec.topic, permissionOverwrites: ow }).then(() => log.push(`Moved #${spec.name} into ${parent.name}`)).catch(e => log.push(`Could not move #${spec.name}: ${e.message}`));
  }
  if (existing) {
    if (spec.type === 'announcement' && community && existing.type === ChannelType.GuildText) {
      await (existing as TextChannel).setType(ChannelType.GuildAnnouncement).then(() => log.push(`Turned #${spec.name} into an announcement channel`)).catch(e => log.push(`Could not convert #${spec.name}: ${e.message}`));
    }
    return existing;
  }
  let type: ChannelType.GuildText | ChannelType.GuildAnnouncement | ChannelType.GuildForum = ChannelType.GuildText;
  if (spec.type === 'announcement' && community) type = ChannelType.GuildAnnouncement;
  if (spec.type === 'forum') type = ChannelType.GuildForum;
  try {
    const c = await g.channels.create({
      name: spec.name, type, parent: parent.id, topic: spec.topic, permissionOverwrites: ow,
      ...(type === ChannelType.GuildForum ? { availableTags: (spec.tags || []).map(name => ({ name })) } : {}),
    });
    log.push(`Created #${spec.name}`);
    return c;
  } catch (e) {
    if (type === ChannelType.GuildText) throw e;
    const c = await g.channels.create({ name: spec.name, type: ChannelType.GuildText, parent: parent.id, topic: spec.topic, permissionOverwrites: ow });
    log.push(`Created #${spec.name} as a text channel (${(e as Error).message})`);
    return c;
  }
}

/** Post a bot message once, or update the one the bot posted earlier (matched by embed title). */
export async function upsertPost(ch: TextChannel | NewsChannel, title: string, text: string, rows: ActionRowBuilder<ButtonBuilder>[] = []) {
  const msgs = await ch.messages.fetch({ limit: 30 });
  const mine = msgs.find(m => m.author.id === ch.client.user.id && m.embeds[0]?.title === title);
  const payload = { embeds: [new EmbedBuilder().setTitle(title).setDescription(text).setColor(COLOR)], components: rows };
  if (mine) { await mine.edit(payload); return mine; }
  const m = await ch.send(payload);
  await m.pin().catch(() => {});
  return m;
}

async function ensureAutoMod(g: Guild, modLog: GuildBasedChannel | undefined, exempt: string[], log: string[]) {
  const have = await g.autoModerationRules.fetch();
  const alert = modLog ? [{ type: AutoModerationActionType.SendAlertMessage, metadata: { channel: modLog.id } }] : [];
  const block = { type: AutoModerationActionType.BlockMessage, metadata: { customMessage: 'Blocked by Kinorix AutoMod. Check #welcome-and-rules.' } };
  const want = [
    { name: 'Kinorix: profanity, slurs and sexual content', triggerType: AutoModerationRuleTriggerType.KeywordPreset, triggerMetadata: { presets: [AutoModerationRuleKeywordPresetType.Profanity, AutoModerationRuleKeywordPresetType.Slurs, AutoModerationRuleKeywordPresetType.SexualContent] }, actions: [block, ...alert] },
    { name: 'Kinorix: spam', triggerType: AutoModerationRuleTriggerType.Spam, actions: [block, ...alert] },
    { name: 'Kinorix: mention spam', triggerType: AutoModerationRuleTriggerType.MentionSpam, triggerMetadata: { mentionTotalLimit: 5, mentionRaidProtectionEnabled: true }, actions: [block, ...alert, { type: AutoModerationActionType.Timeout, metadata: { durationSeconds: 600 } }] },
    { name: 'Kinorix: invite links', triggerType: AutoModerationRuleTriggerType.Keyword, triggerMetadata: { keywordFilter: ['*discord.gg/*', '*discord.com/invite/*', '*discordapp.com/invite/*'] }, actions: [block, ...alert] },
  ];
  for (const r of want) {
    if (have.some(h => h.name === r.name || h.triggerType === r.triggerType && r.triggerType !== AutoModerationRuleTriggerType.Keyword)) continue;
    await g.autoModerationRules.create({ ...r, eventType: AutoModerationRuleEventType.MessageSend, enabled: true, exemptRoles: exempt })
      .then(() => log.push(`AutoMod rule on: ${r.name}`))
      .catch(e => log.push(`AutoMod rule "${r.name}" skipped: ${e.message}`));
  }
}

export function roleButtons() {
  return [new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(BTN.tourney).setLabel('Tournament Pings').setEmoji('🏆').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(BTN.news).setLabel('News Pings').setEmoji('📣').setStyle(ButtonStyle.Secondary),
  )];
}

export async function runSetup(g: Guild, gameUrl: string): Promise<string[]> {
  const log: string[] = [];
  await g.roles.fetch(); await g.channels.fetch();

  // 1. Roles
  const roles: Record<string, Role> = {};
  for (const spec of ROLES) {
    let r = findRole(g, spec.name);
    if (!r) { r = await g.roles.create({ name: spec.name, colors: { primaryColor: spec.color }, hoist: !!spec.hoist, mentionable: !!spec.mentionable, permissions: spec.perms }); log.push(`Created role ${spec.name}`); }
    roles[spec.name] = r;
  }

  // 2. Safety settings, required before Community can be turned on
  await g.edit({
    verificationLevel: Math.max(g.verificationLevel, GuildVerificationLevel.Medium),
    explicitContentFilter: GuildExplicitContentFilter.AllMembers,
    defaultMessageNotifications: GuildDefaultMessageNotifications.OnlyMentions,
  }).then(() => log.push('Safety: verified email + 5 minute account age, media scanned for everyone, notifications set to mentions only'))
    .catch(e => log.push(`Safety settings skipped: ${e.message}`));

  // 3. Categories and channels (announcement channels need Community, handled below)
  let community = g.features.includes(GuildFeature.Community);
  const build = async () => {
    for (const cat of LAYOUT) {
      let parent = g.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === cat.name) as CategoryChannel | undefined;
      if (!parent) { parent = await g.channels.create({ name: cat.name, type: ChannelType.GuildCategory, permissionOverwrites: overwrites(g, cat.who, false, roles) }); log.push(`Created category ${cat.name}`); }
      for (const spec of cat.channels) await ensureChannel(g, parent, spec, overwrites(g, cat.who, !!spec.readOnly, roles), community, log);
    }
  };
  await build();

  // 4. Community: unlocks announcement channels, onboarding, server insights and discovery later
  if (!community) {
    const rules = findText(g, CH.rules), updates = findText(g, CH.discordUpdates);
    await g.edit({ features: [...g.features, GuildFeature.Community], rulesChannel: rules?.id, publicUpdatesChannel: updates?.id })
      .then(() => { community = true; log.push('Community features turned on'); })
      .catch(e => log.push(`Could not turn on Community automatically (${e.message}). Do it by hand: Server Settings > Enable Community.`));
    if (community) { await g.fetch(); await build(); }
  }

  // 5. AutoMod
  await ensureAutoMod(g, findText(g, CH.modLog), [roles[ROLE.team].id, roles[ROLE.mod].id], log);

  // 6. Standing posts
  const accept = [new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(BTN.accept).setLabel("I'm 13+ and I agree").setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setLabel('Play Kinorix').setStyle(ButtonStyle.Link).setURL(gameUrl),
  )];
  const rulesCh = findText(g, CH.rules), rolesCh = findText(g, CH.roles), tCh = findText(g, CH.tourney);
  if (rulesCh) { await upsertPost(rulesCh, RULES_TITLE, RULES(gameUrl), accept); log.push(`Rules and the unlock button posted in #${CH.rules}`); }
  if (rolesCh) { await upsertPost(rolesCh, ROLES_TITLE, ROLES_TEXT, roleButtons()); log.push(`Ping buttons posted in #${CH.roles}`); }
  if (tCh) { await upsertPost(tCh, TOURNEY_TITLE, TOURNEY_TEXT); log.push(`Tournament guide posted in #${CH.tourney}`); }

  // 7. Default channel members land in
  const general = findText(g, CH.general);
  if (general && g.systemChannelId !== general.id) await g.edit({ systemChannel: general.id }).catch(() => {});
  return log;
}
