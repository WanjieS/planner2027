import type { CrmRecord, ProviderId } from '../data/types';
import type { Http } from './google';

/**
 * Tools that connect with a token the owner makes in their own account, because their OAuth needs a
 * server that can keep a secret, and this planner has no server.
 * To add another tool, add one entry here: the settings page and CEO Era read this list.
 */
export type Field = { key: string; label: string; placeholder: string; secret?: boolean };
export type Tool = {
  id: ProviderId;
  name: string;
  what: string;
  /** Where the owner finds the details, in a line or two. */
  how: string;
  link: string;
  fields: Field[];
  load(http: Http, creds: Record<string, string>, now: Date): Promise<CrmRecord[]>;
};

export class ToolError extends Error {}

async function read<T>(http: Http, name: string, url: string, headers: Record<string, string>, body?: unknown): Promise<T> {
  let res;
  try {
    res = await http(url, { method: body === undefined ? 'GET' : 'POST', headers: { accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ToolError(`${name} could not be reached. Check your connection.`);
  }
  if (res.status === 401 || res.status === 403) throw new ToolError(`${name} did not accept those details, or the token is missing a permission.`);
  if (res.status === 429) throw new ToolError(`${name} is asking for a pause. Try again in a few minutes.`);
  if (!res.ok) throw new ToolError(`${name} had a problem (${res.status}). Check the details and try again.`);
  return (await res.json()) as T;
}

const date = (v: unknown) => {
  const n = typeof v === 'string' || typeof v === 'number' ? (/^\d{11,}$/.test(String(v)) ? Number(v) : Date.parse(String(v))) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const notion: Tool = {
  id: 'notion', name: 'Notion', what: 'The pages you changed most recently',
  how: 'In Notion, open Settings, Connections, and make an internal integration. Share the pages you want with it, then copy its token.',
  link: 'https://www.notion.so/profile/integrations', fields: [{ key: 'token', label: 'Integration token', placeholder: 'ntn_...', secret: true }],
  async load(http, { token }) {
    type Page = { id: string; url?: string; last_edited_time?: string; properties?: Record<string, { type: string; title?: { plain_text: string }[] }> };
    const r = await read<{ results?: Page[] }>(http, 'Notion', 'https://api.notion.com/v1/search', { authorization: `Bearer ${token}`, 'Notion-Version': '2026-03-11' }, { filter: { property: 'object', value: 'page' }, sort: { timestamp: 'last_edited_time', direction: 'descending' }, page_size: 12 });
    return (r.results ?? []).filter((p) => p.properties).map((p): CrmRecord => ({
      id: `notion:doc:${p.id}`, provider: 'notion', kind: 'doc', at: date(p.last_edited_time), url: p.url,
      title: Object.values(p.properties!).find((x) => x.type === 'title')?.title?.map((t) => t.plain_text).join('') || 'Untitled page',
    }));
  },
};

export const TOOLS: Tool[] = [notion];
/** Tools that earlier versions could connect. Their keys and copies are removed when the planner opens. */
export const RETIRED = ['hubspot', 'pipedrive', 'monday', 'shopify'];
export const PROVIDER_NAME: Record<ProviderId, string> = { ...(Object.fromEntries(TOOLS.map((t) => [t.id, t.name])) as Record<ProviderId, string>), drive: 'Google Drive', gmail: 'Gmail' };
