import { type Content, DEFAULT_SETTINGS, type GEvent, type Item, type Opportunity, type Post, type Settings, type Task, type Tx, type VoiceNote } from '../../data/types';
import { affirmations } from '../affirm';
import { agenda, expectedBills, overdueItems, progressOf, type Records, timeRange } from '../agenda';
import { coach } from '../coach';
import { authUrl, codeFrom, googleIdFor, type Http, redirectFor, syncCalendar, validClientId } from '../google';
import { hostPart, sumByCurrency, TOOLS } from '../tools';
import { coolFrom, cooling, coolingLeft } from '../wants';

const NOW = new Date(2027, 0, 13, 10); // a Wednesday
const none = (): Records => ({ item: {}, task: {}, tx: {}, idea: {}, voice: {}, meeting: {}, picnic: {}, post: {}, content: {}, opportunity: {}, gevent: {} });
const quiet: Settings = { ...DEFAULT_SETTINGS, reminders: { ...DEFAULT_SETTINGS.reminders, recap: false } };
const item = (p: Partial<Item>): Item => ({ id: 'i1', title: 'Pitch deck', type: 'block', date: '2027-01-13', start: 450, end: 540, notes: '', pillars: ['ceo'], show: ['daily', 'calendar'], createdAt: 1, updatedAt: 1000, ...p });
const day = (r: Records, from = new Date(2027, 0, 13), to = new Date(2027, 0, 14), s = quiet) => agenda(r, s, from, to, NOW);
const month = (r: Records, s = quiet) => day(r, new Date(2027, 0, 1), new Date(2027, 1, 1), s);
const from = (es: ReturnType<typeof day>, f: string) => es.filter((e) => e.from === f);

describe('one entry, many places', () => {
  test('an item carries its places and pillars, and one record backs them all', () => {
    const r = { ...none(), item: { i1: item({}) } };
    expect(from(day(r), 'item')).toEqual([expect.objectContaining({ id: 'i1', on: ['daily', 'calendar'], pillars: ['ceo'], done: false, tick: true })]);
    expect(from(day({ ...r, item: { i1: item({ doneAt: 5 }) } }), 'item')[0]!.done).toBe(true);
    expect(from(day(r, new Date(2027, 0, 14), new Date(2027, 0, 15)), 'item')).toEqual([]);
  });

  test('sprints and monthly work fall on the last day of their period', () => {
    const t = (id: string, horizon: Task['horizon'], due: string): Task => ({ id, title: id, horizon, due, rolled: 0, steps: [], createdAt: 0 });
    const es = from(month({ ...none(), task: { a: t('a', 'daily', '2027-01-13'), b: t('b', 'biweekly', '2027-01-11'), c: t('c', 'monthly', '2027-01-01') } }), 'task');
    expect(es.map((e) => [e.id, e.day, e.on.includes('todo')])).toEqual([['a', '2027-01-13', true], ['b', '2027-01-24', false], ['c', '2027-01-31', false]]);
  });

  test('the 8 PM recap shows from today on and goes once a summary exists', () => {
    const s = DEFAULT_SETTINGS;
    expect(from(month(none(), s), 'recap')).toHaveLength(19);
    const v: VoiceNote = { id: 'v', title: 'Hashing', topic: 'Cybersec', tags: [], transcript: '', seconds: 1, wave: [], at: +NOW };
    expect(from(month({ ...none(), voice: { v } }, s), 'recap')).toHaveLength(18);
  });

  test('a post is due until one is scheduled', () => {
    const p: Post = { id: 'p', topic: 't', at: +new Date(2027, 0, 4) };
    expect(from(month({ ...none(), post: { p } }), 'postdue')[0]!.day).toBe('2027-01-18');
    const c: Content = { id: 'c', title: 'Agri', kind: 'linkedin', field: 'Agri-tech', stage: 'scheduled', date: '2027-01-15', notes: '', createdAt: 0 };
    const es = month({ ...none(), post: { p }, content: { c } });
    expect(from(es, 'postdue')).toEqual([]);
    expect(from(es, 'content')[0]).toMatchObject({ day: '2027-01-15', done: false });
  });

  test('a published piece is not listed twice', () => {
    const c: Content = { id: 'c', title: 'Agri', kind: 'linkedin', field: 'Agri-tech', stage: 'published', date: '2027-01-12', notes: '', createdAt: 0 };
    const es = month({ ...none(), content: { c }, post: { p: { id: 'p', topic: 'Agri', at: +new Date(2027, 0, 12), contentId: 'c' } } });
    expect(es.filter((e) => e.title.includes('Agri'))).toHaveLength(1);
  });

  test('Google events are covered by privacy masking and span their days', () => {
    const g: Record<string, GEvent> = {
      a: { id: 'a', title: 'Trip', allDay: true, startDay: '2027-01-12', endDay: '2027-01-15', start: 0, end: 0 },
      b: { id: 'b', title: 'Late call', allDay: false, start: +new Date(2027, 0, 13, 23), end: +new Date(2027, 0, 14, 0) },
    };
    const es = from(month({ ...none(), gevent: g }), 'google');
    expect(es.map((e) => `${e.title} ${e.day}`)).toEqual(['Trip 2027-01-12', 'Trip 2027-01-13', 'Late call 2027-01-13', 'Trip 2027-01-14']);
    expect(es.every((e) => e.secret)).toBe(true);
    expect(es[2]).toMatchObject({ start: 1380, end: 1440 });
  });

  test('closing dates are ticked by applying', () => {
    const o: Opportunity = { id: 'o', title: 'Analyst', org: 'Bank', kind: 'internship', stage: 'applied', deadline: '2027-01-20', link: '', notes: '', createdAt: 0 };
    expect(from(month({ ...none(), opportunity: { o } }), 'opportunity')[0]).toMatchObject({ title: 'Analyst, Bank', done: true });
  });
});

describe('bills', () => {
  const tx = (id: string, party: string, at: Date, category: Tx['category'] = 'bills'): Tx => ({ id, direction: 'out', amount: 900, fee: 0, party, category, scope: 'personal', essential: true, at: +at, source: 'sms' });
  test('come round a month after the last payment, and stale ones are dropped', () => {
    const list = [tx('1', 'KPLC', new Date(2026, 10, 14)), tx('2', 'KPLC', new Date(2026, 11, 14)), tx('3', 'Rent', new Date(2026, 11, 31), 'rent'), tx('4', 'Old', new Date(2026, 9, 1)), tx('5', 'Cafe', new Date(2026, 11, 14), 'food')];
    expect(expectedBills(list, NOW).map((b) => [b.party, b.day])).toEqual([['KPLC', '2027-01-14'], ['Rent', '2027-01-31']]);
  });
  test('the 31st fits into a short month', () => expect(expectedBills([tx('1', 'Rent', new Date(2027, 0, 31), 'rent')], new Date(2027, 1, 1))[0]!.day).toBe('2027-02-28'));
});

test('the ring ignores events and only reaches 100 when everything is ticked', () => {
  const e = (done: boolean, tick = true) => ({ done, tick }) as never;
  expect(progressOf([])).toEqual({ done: 0, total: 0, pct: 0 });
  expect(progressOf([...Array(199).fill(e(true)), e(false), e(false, false)])).toEqual({ done: 199, total: 200, pct: 99 });
});

test('only unfinished tasks are left behind', () => {
  const list = [item({ id: 'a', type: 'task', date: '2027-01-12' }), item({ id: 'b', type: 'task', date: '2027-01-12', doneAt: 1 }), item({ id: 'c', type: 'block', date: '2027-01-12' }), item({ id: 'd', type: 'task' })];
  expect(overdueItems(list, NOW).map((i) => i.id)).toEqual(['a']);
});

test('times read naturally', () => {
  expect([timeRange(450, 540), timeRange(690, 780), timeRange(0), timeRange(1380, 1440), timeRange()]).toEqual(['7:30 to 9:00 AM', '11:30 AM to 1:00 PM', '12:00 AM', '11:00 PM to 12:00 AM', '']);
});

test('affirmations: edits replace, own ones come first, hidden ones go', () => {
  const list = affirmations([{ id: 'b0', text: 'Mine now', createdAt: 0 }, { id: 'b1', text: '', createdAt: 0, hidden: true }, { id: 'x', text: 'Own', createdAt: 1 }]);
  expect(list.slice(0, 2).map((l) => l.text)).toEqual(['Own', 'Mine now']);
  expect(list.some((l) => l.id === 'b1')).toBe(false);
});

test('a want cools off, a need does not', () => {
  const w = { id: 'w', kind: 'want' as const, title: 'Boots', cost: 5000, coolUntil: coolFrom(+NOW), createdAt: 0 };
  expect(cooling(w, +NOW)).toBe(true);
  expect(coolingLeft(w, +NOW)).toBe('3 days left');
  expect(coolingLeft(w, w.coolUntil - 60_000)).toBe('1 hour left');
  expect(cooling(w, w.coolUntil)).toBe(false);
  expect(cooling({ ...w, kind: 'need' }, +NOW)).toBe(false);
});

test('the coach counts correctly', () => {
  const p = (done: number, total: number) => ({ done, total, pct: total ? Math.floor((done / total) * 100) : 0 });
  expect(coach(p(8, 8), p(8, 8), 0, NOW).title).toBe('All of it, done');
  expect(coach(p(3, 4), p(3, 4), 0, NOW).line).toContain('1 thing');
  expect(coach(p(3, 4), p(3, 4), 0, new Date(2027, 0, 13, 20)).line).toContain('3 of 4 done, 1 thing to go');
});

describe('Google sign-in', () => {
  const id = '123-abc.apps.googleusercontent.com';
  test('uses PKCE and never a secret', () => {
    const u = authUrl({ clientId: id, redirect: redirectFor(id, 'ios', 'ke.bloom.planner'), scopes: ['a', 'b'], challenge: 'c', state: 's' });
    expect(u).toContain('code_challenge_method=S256');
    expect(u).toContain(encodeURIComponent('com.googleusercontent.apps.123-abc:/oauth2redirect'));
    expect(u).not.toContain('secret');
    expect(redirectFor(id, 'android', 'ke.bloom.planner')).toBe('ke.bloom.planner:/oauth2redirect');
    expect([validClientId(id), validClientId('evil.com')]).toEqual([true, false]);
  });
  test('refuses an answer it did not ask for', () => {
    expect(codeFrom('x:/oauth2redirect?state=s&code=4%2Fabc', 's')).toBe('4/abc');
    expect(() => codeFrom('x:/oauth2redirect?state=other&code=1', 's')).toThrow(/did not match/);
    expect(() => codeFrom('x:/oauth2redirect?state=s&error=access_denied', 's')).toThrow(/not completed/);
  });
});

describe('Google Calendar sync', () => {
  type Ev = { id: string; updated?: string; [k: string]: unknown };
  function google(events: Ev[], fail: Record<string, number> = {}) {
    const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
    const http: Http = async (url, init) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
      calls.push({ method, url, body });
      const status = fail[method] ?? 200;
      return { ok: status < 300, status, json: async () => (method === 'GET' ? (url.includes('pageToken') ? { items: events.slice(1) } : { items: events.slice(0, 1), nextPageToken: events.length > 1 ? 'p2' : undefined }) : {}) };
    };
    return { http, calls, sent: () => calls.filter((c) => c.method !== 'GET') };
  }
  const run = (g: ReturnType<typeof google>, items: Item[], push = true, gone: string[] = []) => syncCalendar(g.http, 'tok', { items, push, gone }, NOW);
  const gid = googleIdFor('i1');
  const theirs = (at: number, more: object = {}): Ev => ({ id: gid, summary: 'Pitch deck', updated: new Date(at).toISOString(), start: { dateTime: new Date(2027, 0, 13, 7, 30).toISOString() }, end: { dateTime: new Date(2027, 0, 13, 9).toISOString() }, ...more });

  test('reads every page and sends nothing when pushing is off', async () => {
    const g = google([{ id: 'a', summary: 'One', start: { date: '2027-01-14' }, end: { date: '2027-01-15' } }, { id: 'b', start: { dateTime: '2027-01-14T09:00:00Z' }, end: { dateTime: '2027-01-14T10:00:00Z' } }]);
    const r = await run(g, [item({})], false, ['zzz']);
    expect(r.events.map((e) => [e.title, e.allDay])).toEqual([['One', true], ['Busy', false]]);
    expect(g.sent()).toEqual([]);
  });
  test('sends new blocks with a repeatable id', async () => {
    const g = google([]);
    const r = await run(g, [item({}), item({ id: 'task', type: 'task' }), item({ id: 'any', start: undefined })]);
    expect(g.sent()).toHaveLength(1);
    expect(g.sent()[0]).toMatchObject({ method: 'POST', body: { id: gid, summary: 'Pitch deck' } });
    expect(gid).toMatch(/^[a-v0-9]{5,}$/);
    expect(r.items[0]!.google).toEqual({ id: gid, pushedAt: +NOW });
  });
  test('updates instead of doubling when the block is already there', async () => {
    const g = google([], { POST: 409 });
    await run(g, [item({})]);
    expect(g.sent().map((c) => c.method)).toEqual(['POST', 'PATCH']);
  });
  test('does not send or show again what has not changed', async () => {
    const g = google([theirs(5000)]);
    const r = await run(g, [item({ google: { id: gid, pushedAt: 4000 } })]);
    expect([g.sent().length, r.items.length, r.events.length]).toEqual([0, 0, 0]);
  });
  test('takes a later change from Google', async () => {
    const g = google([theirs(9e6, { summary: 'Moved', start: { dateTime: new Date(2027, 0, 14, 8).toISOString() }, end: { dateTime: new Date(2027, 0, 14, 9).toISOString() } })]);
    const r = await run(g, [item({ google: { id: gid, pushedAt: 4000 } })]);
    expect(r.items[0]).toMatchObject({ title: 'Moved', date: '2027-01-14', start: 480, end: 540 });
    expect(g.sent()).toEqual([]);
  });
  test('keeps a later change made here', async () => {
    const g = google([theirs(20_000)]);
    const r = await run(g, [item({ updatedAt: 90_000, google: { id: gid, pushedAt: 4000 } })]);
    expect(g.sent()[0]).toMatchObject({ method: 'PATCH' });
    expect(r.items[0]!.title).toBe('Pitch deck');
  });
  test('a block deleted in Google stays here and is not sent back', async () => {
    const g = google([]);
    const r = await run(g, [item({ google: { id: gid, pushedAt: 4000 } })]);
    expect(r.items[0]!.google!.off).toBe(true);
    const again = google([]);
    expect((await run(again, r.items)).items).toEqual([]);
    expect(again.sent()).toEqual([]);
  });
  test('deletes there what was deleted here', async () => {
    const g = google([theirs(1)]);
    const r = await run(g, [], true, [gid]);
    expect(g.sent()[0]).toMatchObject({ method: 'DELETE' });
    expect([r.gone, r.events]).toEqual([[gid], []]);
  });
  test('says when the sign-in has ended', () => expect(run(google([], { GET: 401 }), [])).rejects.toMatchObject({ signIn: true }));
});

describe('business tools', () => {
  const tool = (id: string) => TOOLS.find((t) => t.id === id)!;
  const reply = (pick: (url: string, body: string) => unknown, status = 200) => {
    const calls: { url: string; headers?: Record<string, string> }[] = [];
    const http: Http = async (url, init) => (calls.push({ url, headers: init?.headers }), { ok: status < 300, status, json: async () => pick(url, init?.body ?? '') });
    return { http, calls };
  };
  test('addresses cannot point a token somewhere else', () => {
    expect(hostPart('https://Acme.pipedrive.com/deals', '.pipedrive.com')).toBe('acme');
    for (const bad of ['evil.com', 'evil.com/.pipedrive.com', 'a@b', 'acme.pipedrive.com.evil.io', '']) expect(() => hostPart(bad, '.pipedrive.com')).toThrow();
  });
  test('Pipedrive: leads, follow-ups and only this month as revenue', async () => {
    const { http, calls } = reply((u) => (u.includes('status=open') ? { data: [{ id: 1, title: 'Hotel', value: 50000, currency: 'KES' }] } : u.includes('status=won') ? { data: [{ id: 2, title: 'Won', value: 9, currency: 'USD', won_time: '2027-01-05T10:00:00Z' }, { id: 3, title: 'Old', value: 9, won_time: '2026-11-05T10:00:00Z' }] } : { data: null }));
    const r = await tool('pipedrive').load(http, { domain: 'acme', token: 't' }, NOW);
    expect(r.map((x) => [x.kind, x.title])).toEqual([['lead', 'Hotel'], ['revenue', 'Won']]);
    expect(calls.every((c) => c.headers!['x-api-token'] === 't' && !c.url.includes('t='.concat('t&')))).toBe(true);
  });
  test('Shopify: swaps the client details for a day token, then splits paid from unpaid', async () => {
    const order = (id: string, s: string, cancelledAt: string | null = null) => ({ id, name: `#${id}`, createdAt: '2027-01-05T10:00:00Z', cancelledAt, displayFinancialStatus: s, currentTotalPriceSet: { shopMoney: { amount: '1200.00', currencyCode: 'KES' } } });
    const { http, calls } = reply((u) => (u.endsWith('access_token') ? { access_token: 'day' } : { data: { orders: { nodes: [order('1', 'PAID'), order('2', 'PENDING'), order('3', 'REFUNDED'), order('4', 'PAID', 'x')] } } }));
    const r = await tool('shopify').load(http, { shop: 'glow.myshopify.com', clientId: 'c', secret: 's' }, NOW);
    expect(r.map((x) => x.kind)).toEqual(['revenue', 'followup']);
    expect(calls[1]!.headers!['X-Shopify-Access-Token']).toBe('day');
  });
  test('HubSpot still shows deals when tasks are not allowed', async () => {
    const http: Http = async (url, init) => (url.includes('0-27') ? { ok: false, status: 403, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ results: init!.body!.includes('hs_is_closed_won') ? [] : [{ id: '7', properties: { dealname: 'Retainer', amount: '30000', closedate: '2027-02-01T00:00:00Z' } }] }) });
    expect(await tool('hubspot').load(http, { token: 'x' }, NOW)).toEqual([expect.objectContaining({ kind: 'lead', title: 'Retainer', amount: 30000 })]);
  });
  test('monday.com: finds the amount and the stage by column', async () => {
    const col = (type: string, title: string, text: string) => ({ type, text, column: { title } });
    const { http } = reply(() => ({ data: { boards: [{ items_page: { items: [{ id: '1', name: 'Salon site', updated_at: '2027-01-02T00:00:00Z', column_values: [col('status', 'Stage', 'Proposal'), col('numbers', 'Deal value', '45,000')] }, { id: '2', name: 'Paid', updated_at: '2027-01-02T00:00:00Z', column_values: [col('status', 'Stage', 'Won')] }, { id: '3', name: 'No', column_values: [col('status', 'Stage', 'Lost')] }] } }] } }));
    expect((await tool('monday').load(http, { board: '12', token: 't' }, NOW)).map((x) => [x.kind, x.title, x.amount])).toEqual([['lead', 'Salon site', 45000], ['revenue', 'Paid', undefined]]);
  });
  test('Notion: reads titles and skips partial pages', async () => {
    const { http } = reply(() => ({ results: [{ id: '1', url: 'u', last_edited_time: '2027-01-02T00:00:00Z', properties: { Name: { type: 'title', title: [{ plain_text: 'Plan ' }, { plain_text: 'A' }] } } }, { id: '2' }] }));
    expect((await tool('notion').load(http, { token: 't' }, NOW)).map((x) => x.title)).toEqual(['Plan A']);
  });
  test('a refused token is explained', () => expect(tool('notion').load(reply(() => ({}), 401).http, { token: 't' }, NOW)).rejects.toThrow(/did not accept/));
  test('currencies are never mixed', () => {
    const r = (amount: number, currency?: string) => ({ id: '', provider: 'shopify' as const, kind: 'revenue' as const, title: '', amount, currency });
    expect(sumByCurrency([r(1, 'USD'), r(500), r(2, 'USD')])).toEqual([{ currency: 'KES', amount: 500, count: 1 }, { currency: 'USD', amount: 3, count: 2 }]);
  });
});
