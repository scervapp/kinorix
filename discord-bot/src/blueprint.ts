// The Kinorix server layout and the bot's standing messages. Edit names and text here;
// running /setup again adds anything missing and refreshes the bot's own posts. It never deletes.
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';

export const ROLE = {
  team: 'Kinorix Team',
  mod: 'Moderator',
  champion: 'Reigning Champion',
  keeper: 'Keeper',
  tourneyPing: 'Tournament Pings',
  newsPing: 'News Pings',
} as const;

export const ROLES: { name: string; color: number; hoist?: boolean; mentionable?: boolean; perms: bigint[] }[] = [
  { name: ROLE.team, color: 0xf2a93b, hoist: true, perms: [P.ManageGuild, P.ManageChannels, P.ManageRoles, P.ManageMessages, P.ManageThreads, P.ModerateMembers, P.KickMembers, P.BanMembers, P.MentionEveryone, P.ManageEvents, P.ViewAuditLog] },
  { name: ROLE.mod, color: 0x5aa9e6, hoist: true, perms: [P.ManageMessages, P.ManageThreads, P.ModerateMembers, P.KickMembers, P.ViewAuditLog] },
  { name: ROLE.champion, color: 0xe0464e, hoist: true, perms: [] },
  { name: ROLE.keeper, color: 0x6cc070, perms: [] },
  { name: ROLE.tourneyPing, color: 0, mentionable: false, perms: [] },
  { name: ROLE.newsPing, color: 0, mentionable: false, perms: [] },
];

export const CH = {
  rules: 'welcome-and-rules',
  announcements: 'announcements',
  roles: 'get-roles',
  tourney: 'tournament-news',
  legends: 'hall-of-legends',
  tourneyChat: 'tournament-chat',
  general: 'general',
  modLog: 'mod-log',
  discordUpdates: 'discord-updates',
} as const;

/** who: 'everyone' = anyone who joined; 'keepers' = accepted the rules; 'team' = team and mods. */
export type Who = 'everyone' | 'keepers' | 'team';
export interface ChanSpec { name: string; type?: 'text' | 'announcement' | 'forum'; topic: string; readOnly?: boolean; tags?: string[] }
export interface CatSpec { name: string; who: Who; channels: ChanSpec[] }

export const LAYOUT: CatSpec[] = [
  { name: 'START HERE', who: 'everyone', channels: [
    { name: CH.rules, topic: 'Read the rules and press the button to unlock the server. 13+ only.', readOnly: true },
    { name: CH.announcements, type: 'announcement', topic: 'Official Kinorix news, patch notes and events.', readOnly: true },
  ] },
  { name: 'KINORIX', who: 'keepers', channels: [
    { name: CH.roles, topic: 'Pick which pings you want.', readOnly: true },
    { name: CH.general, topic: 'Talk Kinorix: your Kinos, strategy, anything game related.' },
    { name: 'show-your-kinos', topic: 'Screenshots of your Kinos, evolutions and rare genes.' },
    { name: 'breeding-board', topic: 'Looking for a stud or a partner bloodline? Post your Kino, level and genes here.' },
    { name: 'fight-challenges', topic: 'Call out rivals and set up live fights.' },
    { name: 'off-topic', topic: 'Anything that is not Kinorix. Keep it friendly.' },
  ] },
  { name: 'ULTIMATE TOURNAMENT', who: 'keepers', channels: [
    { name: CH.tourney, topic: 'Sign-up reminders, brackets and live results. The bot posts here.', readOnly: true },
    { name: CH.legends, topic: 'Champions, bloodline trophies and the Kinos that fell with honor.', readOnly: true },
    { name: CH.tourneyChat, topic: 'Hype, predictions and post-fight talk for the weekend tournament.' },
  ] },
  { name: 'FEEDBACK', who: 'keepers', channels: [
    { name: 'ideas', type: 'forum', topic: 'One post per idea. Upvote ideas you like with a reaction.', tags: ['Fights', 'Breeding', 'Care', 'Tournament', 'Art', 'Other'] },
    { name: 'bug-reports', type: 'forum', topic: 'One post per bug: what you did, what you expected, what happened, device and browser. Screenshots help.', tags: ['Open', 'Fixed', 'Fights', 'Account', 'Display', 'Other'] },
  ] },
  { name: 'TEAM', who: 'team', channels: [
    { name: 'team-chat', topic: 'Private: team and moderators.' },
    { name: CH.modLog, topic: 'AutoMod alerts and bot notices.' },
    { name: CH.discordUpdates, topic: 'Discord sends its own notices for server admins here.' },
  ] },
];

export const RULES_TITLE = 'Welcome to Kinorix';
export const RULES = (gameUrl: string) => [
  `Kinorix is a game where you raise Kinos: AI creatures with their own personality that remember how you treat them. Care for them, fight, breed bloodlines, and if you dare, enter the Ultimate Weekend Tournament where defeat is permanent.`,
  `**Play now:** ${gameUrl}`,
  '',
  '**Server rules**',
  '1. **13+ only.** You must be at least 13 to play Kinorix and to use Discord.',
  '2. **Be decent.** No harassment, hate, slurs, threats or personal attacks. Trash talk about fights is fine; going after a person is not.',
  '3. **No cheating talk.** Do not share exploits, bots or account selling. Report bugs in #bug-reports instead and you may be rewarded.',
  '4. **No spam or self-promo.** No unsolicited ads, invite links or DM advertising.',
  '5. **Respect the fallen.** Losing a Kino in the tournament hurts. Gloat in #tournament-chat, not in someone\'s DMs.',
  '6. **Keep it safe and clean.** Nothing NSFW or graphic. Never share personal info (real name, age, school, address, photos of yourself), and never ask anyone for theirs. Keep conversations in public channels, and report anyone who pushes for DMs.',
  '7. **Follow Discord\'s Terms and Community Guidelines.** The team\'s call is final.',
  '',
  'Press the button below to confirm you are 13 or older and agree to the rules. That unlocks the rest of the server.',
].join('\n');

export const ROLES_TITLE = 'Pick your pings';
export const ROLES_TEXT = [
  '**Tournament Pings**: sign-up reminders and "your round starts soon" alerts for the weekend tournament.',
  '**News Pings**: patch notes and big announcements.',
  '',
  'Press a button to turn a ping on. Press it again to turn it off.',
].join('\n');

export const TOURNEY_TITLE = 'How the Ultimate Weekend Tournament works';
export const TOURNEY_TEXT = [
  'Every week, in the game, under the Fight tab:',
  '- **Sign-ups:** Monday to **Saturday noon ET**. Entry needs a Lv20+ Kino and 150 coins. At least 8 keepers must enter or it is called off and fees are refunded.',
  '- **Rounds:** Saturday and Sunday evenings ET. Each match has a 30 minute window: be online and press Fight.',
  '- **Stakes:** this is the only place a Kino can die in battle. The winner takes a bloodline trophy.',
  '- **Title match:** Sunday 8 PM ET, the bracket winner challenges the reigning champion.',
  '',
  'This channel gets reminders and live results automatically. Grab **Tournament Pings** in #get-roles so you never miss your round.',
].join('\n');
