import type { CrmRecord, GEvent, Item } from '../data/types';
import { addDays, dayKey, fromDayKey, startOfDay } from './time';

/**
 * Talks to Google Calendar, Drive, Gmail and Classroom. iPhone signs in with OAuth 2.0 and PKCE, and Android
 * with Google Play services, so there is no client secret and no server in between. `http` is passed in, which lets the tests stand in for Google.
 */
export type Http = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export const GOOGLE_SCOPES = {
  calendarRead: 'https://www.googleapis.com/auth/calendar.events.readonly',
  calendarWrite: 'https://www.googleapis.com/auth/calendar.events',
  drive: 'https://www.googleapis.com/auth/drive.metadata.readonly',
  gmail: 'https://www.googleapis.com/auth/gmail.metadata',
  courses: 'https://www.googleapis.com/auth/classroom.courses.readonly',
  coursework: 'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
} as const;

/** Classroom answers with an older name for the same permission, and writing always includes reading. */
const SAME: Record<string, string> = { [GOOGLE_SCOPES.coursework]: 'https://www.googleapis.com/auth/classroom.student-submissions.me.readonly', [GOOGLE_SCOPES.calendarRead]: GOOGLE_SCOPES.calendarWrite };
export const allows = (given: string[], need: string[]) => need.every((x) => given.includes(x) || given.includes(SAME[x] ?? x));

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CLIENT_ID = /^(\d+-[a-z0-9]+)\.apps\.googleusercontent\.com$/;
export const validClientId = (id: string) => CLIENT_ID.test(id.trim());

/** Where Google returns to on iPhone: the client ID written backwards. */
export const redirectFor = (clientId: string) =>
  `com.googleusercontent.apps.${CLIENT_ID.exec(clientId)?.[1] ?? ''}:/oauth2redirect`;

export function authUrl(o: { clientId: string; redirect: string; scopes: string[]; challenge: string; state: string }): string {
  const q = { client_id: o.clientId, redirect_uri: o.redirect, response_type: 'code', scope: o.scopes.join(' '), code_challenge: o.challenge, code_challenge_method: 'S256', state: o.state, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' };
  return `https://accounts.google.com/o/oauth2/v2/auth?${form(q)}`;
}

const form = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

/** Pulls the code out of the address Google sends back, and refuses one that this app did not ask for. */
export function codeFrom(url: string, state: string): string {
  const q = new Map((url.split('?')[1] ?? '').split('#')[0]!.split('&').map((p) => p.split('=').map((x) => decodeURIComponent(x.replace(/\+/g, ' '))) as [string, string]));
  if (q.get('state') !== state) throw new GoogleError('That sign-in did not match the one you started. Please try again.');
  const code = q.get('code');
  if (!code) throw new GoogleError('Google sign-in was not completed.');
  return code;
}

export class GoogleError extends Error {
  constructor(message: string, readonly signIn = false) {
    super(message);
  }
}

/** Says what to do about a refusal from Google Play services on Android. */
export function playProblem(code: string, detail = ''): GoogleError {
  // A wrong setup can also arrive under another code, so it is looked for first.
  if (/DEVELOPER_ERROR/.test(code) || /UNREGISTERED|developer console/i.test(detail)) return new GoogleError('Google does not recognise this app yet. Check that your Google Cloud project has an Android client with the package name and SHA-1 shown here. A new one can take a few minutes to work.');
  if (/CANCEL/.test(code)) return new GoogleError('Google sign-in was closed before it finished.');
  if (/NETWORK|TIMEOUT/.test(code)) return new GoogleError('Google could not be reached. Check your connection and try again.');
  if (/API_NOT_CONNECTED|API_UNAVAILABLE|SERVICE/.test(code)) return new GoogleError('This device needs Google Play services, up to date, to sign in to Google.');
  if (/SIGN_IN_REQUIRED|INVALID_ACCOUNT/.test(code)) return new GoogleError('Google needs you to sign in again. Disconnect, then connect again.', true);
  return new GoogleError(`Google sign-in did not work${code ? ` (${code})` : ''}. Please try again.`);
}

export type Tokens = { access: string; expiresAt: number; refresh?: string; scopes: string[] };

async function token(http: Http, body: Record<string, string>, now: number): Promise<Tokens> {
  const res = await http(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form(body) });
  if (!res.ok) throw new GoogleError('Google ended this sign-in. Connect again to carry on syncing.', res.status === 400 || res.status === 401);
  const t = (await res.json()) as { access_token: string; expires_in: number; refresh_token?: string; scope?: string };
  // Renewed a minute early, so a request never leaves with a token about to lapse.
  return { access: t.access_token, expiresAt: now + (t.expires_in - 60) * 1000, refresh: t.refresh_token, scopes: (t.scope ?? '').split(' ').filter(Boolean) };
}
export const exchangeCode = (http: Http, o: { clientId: string; redirect: string; code: string; verifier: string }, now: number) =>
  token(http, { client_id: o.clientId, redirect_uri: o.redirect, code: o.code, code_verifier: o.verifier, grant_type: 'authorization_code' }, now);
export const refreshAccess = (http: Http, o: { clientId: string; refresh: string }, now: number) =>
  token(http, { client_id: o.clientId, refresh_token: o.refresh, grant_type: 'refresh_token' }, now);
export const revoke = (http: Http, refresh: string) => http('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ token: refresh }) });

/* ---------- calendar ---------- */

const EVENTS = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
type When = { date?: string; dateTime?: string };
type Raw = { id: string; status?: string; summary?: string; updated?: string; start?: When; end?: When; extendedProperties?: { private?: Record<string, string> } };

/** Only what the planner needs: no guests, no descriptions, no places. */
const FIELDS = 'nextPageToken,items(id,status,summary,updated,start,end,extendedProperties/private)';
export const windowFor = (now: Date) => ({ from: addDays(startOfDay(now), -31), to: addDays(startOfDay(now), 120) });

/** Google accepts ids made of a to v and 0 to 9. Deriving it from ours makes a repeated push harmless. */
export const googleIdFor = (itemId: string) => `bloom${itemId.toLowerCase().replace(/[^a-v0-9]/g, '')}`;

export const canPush = (i: Item) => (i.type === 'block' || i.type === 'event') && i.start !== undefined;

function stamp(day: string, minutes: number): string {
  const d = fromDayKey(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes).toISOString();
}

export const toGoogle = (i: Item) => ({
  summary: i.title,
  description: i.notes,
  start: { dateTime: stamp(i.date, i.start!) },
  end: { dateTime: stamp(i.date, i.end !== undefined && i.end > i.start! ? i.end : i.start! + 30) },
  extendedProperties: { private: { bloomItem: i.id } },
});

const spanOf = (r: Raw): Omit<GEvent, 'id' | 'title'> | null => {
  if (r.start?.date && r.end?.date) return { allDay: true, startDay: r.start.date, endDay: r.end.date, start: +fromDayKey(r.start.date), end: +fromDayKey(r.end.date) };
  if (r.start?.dateTime && r.end?.dateTime) return { allDay: false, start: Date.parse(r.start.dateTime), end: Date.parse(r.end.dateTime) };
  return null;
};

export type SyncResult = { events: GEvent[]; /** Items changed by the sync. */ items: Item[]; /** Deletions Google has now carried out. */ gone: string[] };

/**
 * One full round. Local deletions and edits go out first, then everything in the window comes back.
 * If both sides changed an item, the later change wins.
 */
export async function syncCalendar(http: Http, access: string, o: { items: Item[]; push: boolean; gone: string[] }, now: Date): Promise<SyncResult> {
  const headers = { authorization: `Bearer ${access}`, 'content-type': 'application/json' };
  const call = async (url: string, method = 'GET', body?: unknown) => {
    const res = await http(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (res.status === 401) throw new GoogleError('Google ended this sign-in. Connect again to carry on syncing.', true);
    if (res.status === 403) throw new GoogleError('Google did not allow that. Check that calendar access was ticked when you signed in.');
    return res;
  };
  const { from, to } = windowFor(now);

  const remote: Raw[] = [];
  let page = '';
  for (let n = 0; n < 20; n++) {
    const res = await call(`${EVENTS}?${form({ singleEvents: 'true', showDeleted: 'false', maxResults: '250', timeMin: from.toISOString(), timeMax: to.toISOString(), fields: FIELDS, ...(page ? { pageToken: page } : {}) })}`);
    if (!res.ok) throw new GoogleError('Google Calendar could not be read just now.');
    const r = (await res.json()) as { items?: Raw[]; nextPageToken?: string };
    remote.push(...(r.items ?? []));
    if (!r.nextPageToken) break;
    page = r.nextPageToken;
  }
  const found = new Map(remote.map((r) => [r.id, r]));

  const gone: string[] = [];
  if (o.push) {
    for (const id of o.gone) {
      const res = await call(`${EVENTS}/${id}`, 'DELETE');
      if (res.ok || res.status === 404 || res.status === 410) {
        gone.push(id);
        found.delete(id);
      }
    }
  }

  const changed: Item[] = [];
  const ours = new Set<string>();
  const inWindow = (day: string) => day >= dayKey(from) && day < dayKey(to);
  for (const i of o.items) {
    const g = i.google;
    if (g && !g.off) {
      const r = found.get(g.id);
      if (r) ours.add(g.id);
      const theirs = r?.updated ? Date.parse(r.updated) : 0;
      // Our own push also moves `updated`, so allow it a few seconds.
      if (r && theirs > g.pushedAt + 5000 && theirs > i.updatedAt) {
        const span = spanOf(r);
        if (span && !span.allDay) {
          const s = new Date(span.start);
          const start = s.getHours() * 60 + s.getMinutes();
          const length = Math.round((span.end - span.start) / 60_000);
          changed.push({ ...i, title: r.summary?.trim() || i.title, date: dayKey(s), start, end: Math.min(1440, start + length), updatedAt: theirs, google: { id: g.id, pushedAt: theirs } });
          continue;
        }
      }
      if (!r && inWindow(i.date) && i.updatedAt <= g.pushedAt) {
        // Deleted in Google: keep it here, and do not send it back.
        changed.push({ ...i, google: { ...g, off: true } });
        continue;
      }
    }
    if (!o.push || g?.off || !canPush(i) || !inWindow(i.date) || (g && i.updatedAt <= g.pushedAt)) continue;
    const id = g?.id ?? googleIdFor(i.id);
    let res = g ? await call(`${EVENTS}/${id}`, 'PATCH', toGoogle(i)) : await call(EVENTS, 'POST', { id, ...toGoogle(i) });
    // Already there from an earlier try, or from before a restore. Status brings back one that was deleted.
    if (!g && res.status === 409) res = await call(`${EVENTS}/${id}`, 'PATCH', { ...toGoogle(i), status: 'confirmed' });
    if (g && (res.status === 404 || res.status === 410)) {
      changed.push({ ...i, google: { ...g, off: true } });
      continue;
    }
    if (!res.ok) throw new GoogleError('A time block could not be sent to Google Calendar.');
    ours.add(id);
    changed.push({ ...i, google: { id, pushedAt: Math.max(+now, i.updatedAt) } });
  }

  const events = [...found.values()].flatMap((r): GEvent[] => {
    const span = r.status === 'cancelled' || ours.has(r.id) || o.gone.includes(r.id) ? null : spanOf(r);
    return span ? [{ id: r.id, title: r.summary?.trim() || 'Busy', ...span }] : [];
  });
  return { events, items: changed, gone };
}

/* ---------- drive and mail ---------- */

export async function recentDocs(http: Http, access: string): Promise<CrmRecord[]> {
  const res = await http(`https://www.googleapis.com/drive/v3/files?${form({ q: "trashed = false and mimeType != 'application/vnd.google-apps.folder'", orderBy: 'modifiedTime desc', pageSize: '12', fields: 'files(id,name,modifiedTime,webViewLink)' })}`, { headers: { authorization: `Bearer ${access}` } });
  if (!res.ok) throw new GoogleError('Google Drive could not be read. Check that Drive access was allowed and the Drive API is on.', res.status === 401);
  const r = (await res.json()) as { files?: { id: string; name: string; modifiedTime?: string; webViewLink?: string }[] };
  return (r.files ?? []).map((f) => ({ id: `drive:doc:${f.id}`, provider: 'drive', kind: 'doc', title: f.name, at: f.modifiedTime ? Date.parse(f.modifiedTime) : undefined, url: f.webViewLink }));
}

/** Starred mail becomes follow-ups. Only the subject and sender are read, never the message. */
export async function starredMail(http: Http, access: string): Promise<CrmRecord[]> {
  const headers = { authorization: `Bearer ${access}` };
  const base = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
  const list = await http(`${base}?labelIds=STARRED&maxResults=12`, { headers });
  if (!list.ok) throw new GoogleError('Gmail could not be read. Check that Gmail access was allowed and the Gmail API is on.', list.status === 401);
  const { messages = [] } = (await list.json()) as { messages?: { id: string }[] };
  const all = await Promise.all(messages.map(async ({ id }): Promise<CrmRecord[]> => {
    const res = await http(`${base}/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`, { headers });
    if (!res.ok) return [];
    const m = (await res.json()) as { internalDate?: string; payload?: { headers?: { name: string; value: string }[] } };
    const head = (n: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === n)?.value ?? '';
    return [{ id: `gmail:followup:${id}`, provider: 'gmail', kind: 'followup', title: head('subject') || 'No subject', stage: head('from').replace(/\s*<[^>]*>\s*$/, '').replace(/^"|"$/g, ''), at: m.internalDate ? Number(m.internalDate) : undefined }];
  }));
  return all.flat();
}
