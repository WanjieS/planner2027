import type { SlackChannel, SlackMessage } from '../data/types';
import type { Http } from './google';

/**
 * Reads chosen channels from the owner's Slack with a token they make themselves. It can only read:
 * the app they create has no permission to post, and direct messages are never asked for.
 */
export class SlackError extends Error {}

const SCOPES = ['channels:read', 'channels:history', 'groups:read', 'groups:history', 'users:read'];
const MANIFEST = {
  _metadata: { major_version: 2 },
  display_information: { name: 'Bloom planner', description: 'Shows chosen channels in my own planner' },
  oauth_config: { scopes: { user: SCOPES } },
  settings: { org_deploy_enabled: false, socket_mode_enabled: false, token_rotation_enabled: false },
};
/** Slack's own page for a new app, with every permission already filled in. */
export const SLACK_NEW_APP = `https://api.slack.com/apps?new_app=1&manifest_json=${encodeURIComponent(JSON.stringify(MANIFEST))}`;

export function checkSlackToken(raw: string): string {
  const t = raw.trim();
  if (/^xoxb-/.test(t)) throw new SlackError('That is a bot token. Copy the User OAuth Token instead, which starts with xoxp-.');
  if (!/^xoxp-[A-Za-z0-9-]+$/.test(t)) throw new SlackError('That does not look like a Slack user token. It starts with xoxp-.');
  return t;
}

const WHY: Record<string, string> = {
  invalid_auth: 'Slack did not accept that token. Copy it again from OAuth & Permissions.',
  not_authed: 'Slack did not accept that token. Copy it again from OAuth & Permissions.',
  token_revoked: 'Slack has ended this sign-in. Connect again with a new token.',
  token_expired: 'Slack has ended this sign-in. Connect again with a new token.',
  account_inactive: 'Slack says this account is no longer active in that workspace.',
  missing_scope: 'The Slack app is missing a permission. Create it again with the button above.',
};

async function call<T>(http: Http, token: string, method: string, args: Record<string, string> = {}): Promise<T> {
  let res;
  try {
    const q = Object.entries(args).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    res = await http(`https://slack.com/api/${method}${q ? `?${q}` : ''}`, { headers: { authorization: `Bearer ${token}` } });
  } catch {
    throw new SlackError('Slack could not be reached. Check your connection.');
  }
  if (res.status === 429) throw new SlackError('Slack is asking for a pause. Try again in a minute.');
  if (!res.ok) throw new SlackError(`Slack had a problem (${res.status}). Try again in a little while.`);
  const r = (await res.json()) as { ok: boolean; error?: string } & T;
  if (!r.ok) throw Object.assign(new SlackError(WHY[r.error ?? ''] ?? 'Slack could not do that just now.'), { code: r.error });
  return r;
}

export async function slackAccount(http: Http, token: string) {
  const r = await call<{ url: string; team: string; user_id: string }>(http, token, 'auth.test');
  return { team: r.team, url: r.url, userId: r.user_id };
}

/** Channels the owner has joined, public and private. */
export async function slackChannels(http: Http, token: string): Promise<SlackChannel[]> {
  const out: SlackChannel[] = [];
  let cursor = '';
  for (let n = 0; n < 10; n++) {
    const r = await call<{ channels: { id: string; name: string }[]; response_metadata?: { next_cursor?: string } }>(http, token, 'users.conversations', { types: 'public_channel,private_channel', exclude_archived: 'true', limit: '200', ...(cursor ? { cursor } : {}) });
    out.push(...r.channels.map((c) => ({ id: c.id, name: c.name })));
    cursor = r.response_metadata?.next_cursor ?? '';
    if (!cursor) break;
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

const ENTITY: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&' };
/** Turns Slack's markup into plain words. */
export function slackText(raw: string, names: Record<string, string>): string {
  return raw
    .replace(/<@([A-Z0-9]+)(?:\|([^>]+))?>/g, (_, id: string, label?: string) => `@${names[id] ?? label ?? 'someone'}`)
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, '#$1')
    .replace(/<!subteam\^[A-Z0-9]+(?:\|@?([^>]+))?>/g, (_, label?: string) => `@${label ?? 'group'}`)
    .replace(/<!(here|channel|everyone)[^>]*>/g, '@$1')
    .replace(/<!date\^[^|>]*\|([^>]*)>/g, '$1')
    .replace(/<(?:https?:|mailto:|tel:)[^|>]*\|([^>]+)>/g, '$1')
    .replace(/<((?:https?:|mailto:|tel:)[^>]+)>/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/&(?:lt|gt|amp);/g, (m) => ENTITY[m]!)
    .trim();
}

type Raw = { ts: string; subtype?: string; user?: string; username?: string; text?: string; reply_count?: number; files?: { name?: string; title?: string }[] };
/** Comings, goings and renames are left out. */
const REAL = new Set([undefined, 'thread_broadcast', 'file_share', 'me_message', 'bot_message']);
const idsIn = (r: Raw) => [...(r.user ? [r.user] : []), ...[...(r.text ?? '').matchAll(/<@([A-Z0-9]+)/g)].map((m) => m[1]!)];

export const SLACK_DAYS = 31;

/** The last month of the chosen channels, newest first. `names` grows, so each person is only looked up once. */
export async function slackMessages(http: Http, token: string, o: { channels: SlackChannel[]; url: string; userId: string; names: Record<string, string> }, now: Date): Promise<{ messages: SlackMessage[]; names: Record<string, string>; missed: string[] }> {
  const oldest = String(Math.floor(+now / 1000) - SLACK_DAYS * 86_400);
  const missed: string[] = [];
  const found: { c: SlackChannel; r: Raw }[] = [];
  for (const c of o.channels) {
    try {
      const h = await call<{ messages: Raw[] }>(http, token, 'conversations.history', { channel: c.id, limit: '40', oldest });
      found.push(...h.messages.filter((r) => REAL.has(r.subtype)).map((r) => ({ c, r })));
    } catch (e) {
      // One channel the owner has left should not hide the others.
      const code = (e as { code?: string }).code;
      if (code !== 'channel_not_found' && code !== 'not_in_channel') throw e;
      missed.push(c.name);
    }
  }
  const names = { ...o.names };
  const unknown = [...new Set(found.flatMap(({ r }) => idsIn(r)))].filter((id) => !names[id]).slice(0, 60);
  await Promise.all(unknown.map(async (id) => {
    const u = await call<{ user: { name: string; real_name?: string; profile?: { display_name?: string; real_name?: string } } }>(http, token, 'users.info', { user: id }).catch(() => null);
    if (u) names[id] = u.user.profile?.display_name || u.user.profile?.real_name || u.user.real_name || u.user.name;
  }));
  const base = o.url.replace(/\/?$/, '/');
  const messages = found.map(({ c, r }): SlackMessage => {
    const files = (r.files ?? []).map((f) => f.title || f.name).filter(Boolean).join(', ');
    const text = slackText(r.text ?? '', names);
    return {
      id: `${c.id}:${r.ts}`, channel: c.id, channelName: c.name, author: (r.user && names[r.user]) || r.username || 'Someone', at: Math.round(Number(r.ts) * 1000),
      text: text || (files ? `Shared ${files}` : 'Shared something without words'), replies: r.reply_count || undefined,
      mention: (r.text ?? '').includes(`<@${o.userId}`) || /<!(here|channel|everyone)/.test(r.text ?? '') || undefined,
      mine: r.user === o.userId || undefined, url: `${base}archives/${c.id}/p${r.ts.replace('.', '')}`,
    };
  });
  return { messages: messages.sort((a, b) => b.at - a.at), names, missed };
}
