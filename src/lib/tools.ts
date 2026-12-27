import type { CrmRecord, ProviderId } from '../data/types';
import type { Http } from './google';

/**
 * Business tools that connect with a token the owner makes in their own account. These companies only
 * offer OAuth to apps with a server that can keep a secret, and this planner has no server.
 * To add another tool, add one entry here: the settings page and the CEO Era dashboard read this list.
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

const monthStart = (now: Date) => new Date(now.getFullYear(), now.getMonth(), 1);
const num = (v: unknown) => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? undefined : n;
};
const date = (v: unknown) => {
  const n = typeof v === 'string' || typeof v === 'number' ? (/^\d{11,}$/.test(String(v)) ? Number(v) : Date.parse(String(v))) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
/** Accepts "acme", "acme.pipedrive.com" or the whole address, and nothing that could point elsewhere. */
export function hostPart(v: string, suffix: string): string {
  const name = v.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]!.replace(new RegExp(`${suffix.replace(/\./g, '\\.')}$`), '');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new ToolError(`That does not look like a ${suffix.slice(1)} address.`);
  return name;
}

const hubspot: Tool = {
  id: 'hubspot', name: 'HubSpot', what: 'Open deals, tasks due and deals won this month',
  how: 'In HubSpot, open Development, Keys, Service keys and create one with read access to deals and contacts.',
  link: 'https://app.hubspot.com/', fields: [{ key: 'token', label: 'Service key', placeholder: 'pat-...', secret: true }],
  async load(http, { token }, now) {
    const headers = { authorization: `Bearer ${token}` };
    type Deals = { results?: { id: string; properties: Record<string, string | null> }[] };
    const search = (type: string, filters: object[], properties: string[], sort: string) => read<Deals>(http, 'HubSpot', `https://api.hubapi.com/crm/objects/2026-03/${type}/search`, headers, { filterGroups: [{ filters }], properties, sorts: [sort], limit: 50, after: '0' });
    const props = ['dealname', 'amount', 'dealstage', 'closedate', 'deal_currency_code'];
    const [open, won, tasks] = await Promise.all([
      search('0-3', [{ propertyName: 'hs_is_closed', operator: 'EQ', value: 'false' }], props, 'closedate'),
      search('0-3', [{ propertyName: 'hs_is_closed_won', operator: 'EQ', value: 'true' }, { propertyName: 'closedate', operator: 'GTE', value: String(+monthStart(now)) }], props, 'closedate'),
      // Tasks need a second permission. Deals are still worth showing without it.
      search('0-27', [{ propertyName: 'hs_task_status', operator: 'NEQ', value: 'COMPLETED' }], ['hs_task_subject', 'hs_timestamp'], 'hs_timestamp').catch(() => ({ results: [] }) as Deals),
    ]);
    const deal = (kind: 'lead' | 'revenue') => ({ id, properties: p }: { id: string; properties: Record<string, string | null> }): CrmRecord => ({ id: `hubspot:${kind}:${id}`, provider: 'hubspot', kind, title: p.dealname || 'Untitled deal', amount: num(p.amount), currency: p.deal_currency_code ?? undefined, at: date(p.closedate) });
    return [
      ...(open.results ?? []).map(deal('lead')), ...(won.results ?? []).map(deal('revenue')),
      ...(tasks.results ?? []).map(({ id, properties: p }): CrmRecord => ({ id: `hubspot:followup:${id}`, provider: 'hubspot', kind: 'followup', title: p.hs_task_subject || 'Follow up', at: date(p.hs_timestamp) })),
    ];
  },
};

const pipedrive: Tool = {
  id: 'pipedrive', name: 'Pipedrive', what: 'Open deals, activities due and deals won this month',
  how: 'In Pipedrive, open your profile, Personal preferences, API, and copy your personal token.',
  link: 'https://app.pipedrive.com/settings/api', fields: [{ key: 'domain', label: 'Company address', placeholder: 'yourcompany.pipedrive.com' }, { key: 'token', label: 'API token', placeholder: '', secret: true }],
  async load(http, { domain = '', token = '' }, now) {
    const base = `https://${hostPart(domain, '.pipedrive.com')}.pipedrive.com/api/v2`;
    const get = <T,>(path: string) => read<{ data?: T[] | null }>(http, 'Pipedrive', `${base}/${path}`, { 'x-api-token': token });
    type Deal = { id: number; title: string; value?: number; currency?: string; won_time?: string | null; expected_close_date?: string | null };
    const [open, won, todo] = await Promise.all([
      get<Deal>('deals?status=open&sort_by=update_time&sort_direction=desc&limit=50'),
      get<Deal>('deals?status=won&sort_by=update_time&sort_direction=desc&limit=100'),
      get<{ id: number; subject: string; due_date?: string; type?: string }>('activities?done=false&sort_by=due_date&limit=50'),
    ]);
    return [
      ...(open.data ?? []).map((d): CrmRecord => ({ id: `pipedrive:lead:${d.id}`, provider: 'pipedrive', kind: 'lead', title: d.title, amount: num(d.value), currency: d.currency, at: date(d.expected_close_date) })),
      ...(won.data ?? []).filter((d) => (date(d.won_time) ?? 0) >= +monthStart(now)).map((d): CrmRecord => ({ id: `pipedrive:revenue:${d.id}`, provider: 'pipedrive', kind: 'revenue', title: d.title, amount: num(d.value), currency: d.currency, at: date(d.won_time) })),
      ...(todo.data ?? []).map((a): CrmRecord => ({ id: `pipedrive:followup:${a.id}`, provider: 'pipedrive', kind: 'followup', title: a.subject, stage: a.type, at: date(a.due_date) })),
    ];
  },
};

const monday: Tool = {
  id: 'monday', name: 'monday.com', what: 'The items on one deals or clients board',
  how: 'In monday.com, open your picture, Developers, My access tokens. The board ID is the number at the end of the board address.',
  link: 'https://monday.com/', fields: [{ key: 'board', label: 'Board ID', placeholder: '1234567890' }, { key: 'token', label: 'API token', placeholder: '', secret: true }],
  async load(http, { board = '', token = '' }, now) {
    if (!/^\d+$/.test(board.trim())) throw new ToolError('The board ID is only numbers.');
    const query = `query ($ids: [ID!]) { boards(ids: $ids) { items_page(limit: 100) { items { id name url updated_at column_values { type text column { title } } } } } }`;
    type Reply = { errors?: unknown[]; data?: { boards?: { items_page: { items: { id: string; name: string; url?: string; updated_at?: string; column_values: { type: string; text: string | null; column: { title: string } }[] }[] } }[] } };
    const r = await read<Reply>(http, 'monday.com', 'https://api.monday.com/v2', { authorization: token, 'API-Version': '2026-10' }, { query, variables: { ids: [board.trim()] } });
    const page = r.data?.boards?.[0];
    if (!page) throw new ToolError('monday.com could not find that board with this token.');
    return page.items_page.items.flatMap((i): CrmRecord[] => {
      const col = (type: RegExp, title: RegExp) => i.column_values.find((c) => type.test(c.type) && title.test(c.column.title) && c.text)?.text ?? undefined;
      const stage = col(/^status$/, /./);
      const amount = num(col(/^numbers$/, /amount|value|deal|price|revenue|kes|total/i)?.replace(/,/g, ''));
      const at = date(col(/^date$/, /./));
      const won = /\b(won|paid|done|closed won)\b/i.test(stage ?? '');
      if (/\b(lost|cancel+ed)\b/i.test(stage ?? '')) return [];
      const base = { provider: 'monday' as const, title: i.name, stage, amount, at: at ?? date(i.updated_at), url: i.url };
      if (won) return (base.at ?? 0) >= +monthStart(now) ? [{ ...base, id: `monday:revenue:${i.id}`, kind: 'revenue' }] : [];
      return [{ ...base, id: `monday:lead:${i.id}`, kind: 'lead' }, ...(at !== undefined ? [{ ...base, amount: undefined, id: `monday:followup:${i.id}`, kind: 'followup' as const }] : [])];
    });
  },
};

const shopify: Tool = {
  id: 'shopify', name: 'Shopify', what: 'Paid orders this month and orders still waiting for payment',
  how: 'In the Shopify Dev Dashboard, make an app for your own store with read_orders, install it, then copy its client ID and secret from Settings.',
  link: 'https://dev.shopify.com/dashboard/', fields: [{ key: 'shop', label: 'Store address', placeholder: 'yourstore.myshopify.com' }, { key: 'clientId', label: 'Client ID', placeholder: '' }, { key: 'secret', label: 'Client secret', placeholder: '', secret: true }],
  async load(http, { shop = '', clientId = '', secret = '' }, now) {
    const host = `https://${hostPart(shop, '.myshopify.com')}.myshopify.com`;
    // Shopify gives a new token each time, good for a day, so only the client details are ever stored.
    const { access_token } = await read<{ access_token: string }>(http, 'Shopify', `${host}/admin/oauth/access_token`, {}, { grant_type: 'client_credentials', client_id: clientId.trim(), client_secret: secret.trim() });
    const m = monthStart(now);
    const since = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-01`;
    const query = `query ($q: String) { orders(first: 100, sortKey: CREATED_AT, reverse: true, query: $q) { nodes { id name createdAt cancelledAt displayFinancialStatus currentTotalPriceSet { shopMoney { amount currencyCode } } } } }`;
    type Reply = { data?: { orders?: { nodes: { id: string; name: string; createdAt: string; cancelledAt: string | null; displayFinancialStatus: string | null; currentTotalPriceSet: { shopMoney: { amount: string; currencyCode: string } } }[] } } };
    const r = await read<Reply>(http, 'Shopify', `${host}/admin/api/2026-10/graphql.json`, { 'X-Shopify-Access-Token': access_token }, { query, variables: { q: `created_at:>=${since}` } });
    if (!r.data?.orders) throw new ToolError('Shopify did not allow orders to be read. Check that the app has read_orders.');
    return r.data.orders.nodes.filter((o) => !o.cancelledAt && !/REFUNDED|VOIDED|EXPIRED/.test(o.displayFinancialStatus ?? '')).map((o): CrmRecord => {
      const paid = o.displayFinancialStatus === 'PAID';
      const { amount, currencyCode } = o.currentTotalPriceSet.shopMoney;
      return { id: `shopify:${paid ? 'revenue' : 'followup'}:${o.id}`, provider: 'shopify', kind: paid ? 'revenue' : 'followup', title: paid ? `Order ${o.name}` : `Order ${o.name} is not paid yet`, amount: num(amount), currency: currencyCode, at: date(o.createdAt) };
    });
  },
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

export const TOOLS: Tool[] = [hubspot, pipedrive, monday, shopify, notion];
export const PROVIDER_NAME: Record<ProviderId, string> = { ...(Object.fromEntries(TOOLS.map((t) => [t.id, t.name])) as Record<ProviderId, string>), drive: 'Google Drive', gmail: 'Gmail' };

/** Adds amounts up by currency. A shilling and a dollar are never summed together. */
export function sumByCurrency(list: CrmRecord[]): { currency: string; amount: number; count: number }[] {
  const by = new Map<string, { amount: number; count: number }>();
  for (const r of list) {
    if (r.amount === undefined) continue;
    const c = r.currency || 'KES';
    const t = by.get(c) ?? { amount: 0, count: 0 };
    by.set(c, { amount: t.amount + r.amount, count: t.count + 1 });
  }
  return [...by].map(([currency, t]) => ({ currency, ...t })).sort((a, b) => b.amount - a.amount);
}
