import { Platform } from 'react-native';
import { GoogleError, GOOGLE_SCOPES, recentDocs, starredMail, syncCalendar } from '../lib/google';
import { type Tool, ToolError, TOOLS } from '../lib/tools';
import { googleAccess, googleScopes, signInToGoogle, signOutOfGoogle } from '../platform/google';
import { secrets } from '../platform/secrets';
import { all, replaceAll, saveAll, saveSettings, settings, useData } from './store';
import type { CrmRecord, ProviderId, Settings } from './types';

/**
 * Connected services. Sign-ins and tokens go to the Keychain or Keystore. What comes back from a service
 * goes into the encrypted database, so it is unreadable while the planner is locked. Syncing only runs
 * while the planner is open.
 */
const slot = (id: ProviderId) => `bloom.tool.${id}`;
const isOpen = () => !!useData.getState().data.settings.settings;
const why = (e: unknown) => (e instanceof GoogleError || e instanceof ToolError ? e.message : 'This could not be synced just now.');

const setTool = (id: ProviderId, v: Settings['tools'][ProviderId]) => {
  const tools = { ...settings().tools, [id]: v };
  if (!v) delete tools[id];
  return saveSettings({ tools });
};

/* ---------- google ---------- */

export type GoogleService = 'calendar' | 'drive' | 'gmail';

/** Asks Google only for what is switched on, so each service added later is its own clear question. */
function scopesFor(on: Set<GoogleService>, push: boolean): string[] {
  return [...(on.has('calendar') ? [push ? GOOGLE_SCOPES.calendarWrite : GOOGLE_SCOPES.calendarRead] : []), ...(on.has('drive') ? [GOOGLE_SCOPES.drive] : []), ...(on.has('gmail') ? [GOOGLE_SCOPES.gmail] : [])];
}
const googleOn = () => {
  const s = settings();
  return new Set<GoogleService>([...(s.calendar.on ? (['calendar'] as const) : []), ...(s.tools.drive ? (['drive'] as const) : []), ...(s.tools.gmail ? (['gmail'] as const) : [])]);
};

export async function connectGoogle(service: GoogleService, clientId: string, push = settings().calendar.push) {
  const on = googleOn().add(service);
  const need = scopesFor(on, push);
  const have = await googleScopes();
  if (!need.every((x) => have.includes(x) || (x === GOOGLE_SCOPES.calendarRead && have.includes(GOOGLE_SCOPES.calendarWrite)))) await signInToGoogle(clientId, need);
  if (service === 'calendar') await saveSettings({ calendar: { ...settings().calendar, on: true, push } });
  else await setTool(service, { syncedAt: 0 });
  await syncService(service);
}

export async function disconnectGoogle(service: GoogleService) {
  if (service === 'calendar') {
    await replaceAll('gevent', []);
    await saveSettings({ calendar: { ...settings().calendar, on: false, gone: [] } });
  } else await disconnectTool(service);
  if (googleOn().size === 0) await signOutOfGoogle();
}

let running: Promise<void> | null = null;
let again = false;
/** One sync at a time. A request that arrives during one runs straight after it. */
export function syncGoogleCalendar(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      const s = settings().calendar;
      if (!s.on || !isOpen()) return;
      const before = new Map(all('item').map((i) => [i.id, i.updatedAt]));
      const r = await syncCalendar(fetch, await googleAccess(), { items: all('item'), push: s.push, gone: s.gone }, new Date());
      if (!isOpen()) return;
      const now = useData.getState().data.item;
      // An item edited or deleted while the sync was in flight keeps the owner's version, plus its link.
      await saveAll('item', r.items.flatMap((i) => (!now[i.id] ? [] : now[i.id]!.updatedAt === before.get(i.id) ? [i] : [{ ...now[i.id]!, google: i.google }])));
      await replaceAll('gevent', r.events);
      const c = settings().calendar;
      await saveSettings({ calendar: { ...c, syncedAt: Date.now(), gone: c.gone.filter((id) => !r.gone.includes(id)) } });
    } while (again);
  })().finally(() => (running = null));
  return running;
}

/* ---------- business tools ---------- */

export async function connectTool(tool: Tool, creds: Record<string, string>) {
  // The first read is the test. Nothing is kept unless it works.
  const records = await tool.load(fetch, creds, new Date());
  await secrets.set(slot(tool.id), JSON.stringify(creds));
  await store(tool.id, records);
}

export async function disconnectTool(id: ProviderId) {
  await secrets.remove(slot(id));
  await replaceAll('crm', [], (r) => r.provider === id);
  await setTool(id, undefined);
}

async function store(id: ProviderId, records: CrmRecord[]) {
  await replaceAll('crm', records, (r) => r.provider === id);
  await setTool(id, { syncedAt: Date.now() });
}

export async function syncService(id: ProviderId | 'calendar') {
  if (id === 'calendar') return syncGoogleCalendar();
  try {
    if (id === 'drive') return await store(id, await recentDocs(fetch, await googleAccess()));
    if (id === 'gmail') return await store(id, await starredMail(fetch, await googleAccess()));
    const raw = await secrets.get(slot(id));
    const tool = TOOLS.find((t) => t.id === id);
    if (!raw || !tool) throw new ToolError('Connect this again. Sign-ins are not part of a backup.');
    const records = await tool.load(fetch, JSON.parse(raw) as Record<string, string>, new Date());
    if (isOpen()) await store(id, records);
  } catch (e) {
    if (isOpen()) await setTool(id, { syncedAt: settings().tools[id]?.syncedAt ?? 0, problem: why(e) });
    throw e;
  }
}

const STALE = 10 * 60_000;
/** Runs whenever the planner opens or returns to the front, but not more than every ten minutes. */
export async function syncConnections() {
  if (Platform.OS === 'web') return;
  const s = settings();
  const old = (at: number) => Date.now() - at > STALE;
  const jobs = (Object.keys(s.tools) as ProviderId[]).filter((id) => old(s.tools[id]!.syncedAt));
  await Promise.allSettled([...(s.calendar.on && old(s.calendar.syncedAt) ? [syncGoogleCalendar()] : []), ...jobs.map(syncService)]);
}

/** Part of erasing everything: access is withdrawn at Google, and every token leaves the phone. */
export async function forgetConnections() {
  await signOutOfGoogle();
  await Promise.all(TOOLS.map((t) => secrets.remove(slot(t.id))));
}
export { why as reasonFor };
