import type { Collections, Content, Item, ItemType, Opportunity, Pillar, Settings, Surface } from '../data/types';
import { nextPostDue } from './reminders';
import { addDays, dayKey, fromDayKey, periodOf, startOfDay } from './time';

export type Records = { [K in 'item' | 'task' | 'tx' | 'idea' | 'voice' | 'meeting' | 'picnic' | 'post' | 'content' | 'opportunity' | 'gevent']: Record<string, Collections[K]> };

/**
 * One line on any schedule, board or calendar. Most are worked out from records that live elsewhere,
 * so there is a single copy of everything and finishing it in one place finishes it in all of them.
 */
export type Entry = {
  key: string;
  from: 'item' | 'task' | 'content' | 'opportunity' | 'bill' | 'recap' | 'log' | 'postdue' | 'google';
  /** The record behind it. */
  id: string;
  title: string;
  type: ItemType;
  pillars: Pillar[];
  on: Surface[];
  day: string;
  /** Minutes after midnight. */
  start?: number;
  end?: number;
  note?: string;
  done: boolean;
  /** Can be ticked. Events and logs only inform. */
  tick: boolean;
  /** Money, clients or a synced calendar: covered when privacy masking is on. */
  secret?: boolean;
};

const minutesOf = (at: number) => new Date(at).getHours() * 60 + new Date(at).getMinutes();

export const DEFAULT_SHOW: Record<ItemType, Surface[]> = {
  task: ['todo', 'weekly', 'calendar'],
  block: ['daily', 'weekly', 'calendar'],
  event: ['daily', 'weekly', 'calendar', 'rundown'],
  deadline: ['weekly', 'calendar', 'rundown'],
};

export type Bill = { party: string; amount: number; day: string };

/** Bills and rent paid in the last month or so that have not come round again yet. */
export function expectedBills(txs: Collections['tx'][], now: Date): Bill[] {
  const last = new Map<string, Collections['tx']>();
  for (const t of txs) {
    if (t.direction !== 'out' || (t.category !== 'bills' && t.category !== 'rent')) continue;
    const seen = last.get(t.party);
    if (!seen || t.at > seen.at) last.set(t.party, t);
  }
  const out: Bill[] = [];
  for (const t of last.values()) {
    const d = new Date(t.at);
    // The 31st becomes the last day of a shorter month.
    const end = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate();
    const due = new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), end));
    // More than a week late means it was probably a one-off.
    if (+due >= +addDays(startOfDay(now), -7)) out.push({ party: t.party, amount: t.amount, day: dayKey(due) });
  }
  return out;
}

export const itemEntry = (i: Item): Entry => ({
  key: `item:${i.id}`, from: 'item', id: i.id, title: i.title, type: i.type, pillars: i.pillars, on: i.show, day: i.date, start: i.start, end: i.end, note: i.notes || undefined, done: !!i.doneAt, tick: i.type !== 'event',
});

const contentEntry = (c: Content): Entry => ({
  key: `content:${c.id}`, from: 'content', id: c.id, title: c.title, type: 'deadline', pillars: ['content'], on: ['weekly', 'calendar', 'rundown'], day: c.date!, note: c.field, done: c.stage === 'published', tick: true,
});

const opportunityEntry = (o: Opportunity): Entry => ({
  key: `opportunity:${o.id}`, from: 'opportunity', id: o.id, title: o.org ? `${o.title}, ${o.org}` : o.title, type: 'deadline', pillars: ['career', 'content'], on: ['weekly', 'calendar', 'rundown'], day: o.deadline!, note: 'Closing date', done: o.stage !== 'saved', tick: true,
});

/** Everything dated from the first day up to, but not including, the last. */
export function agenda(r: Records, s: Settings, from: Date, to: Date, now: Date): Entry[] {
  const a = dayKey(from);
  const z = dayKey(to);
  const inside = (day: string) => day >= a && day < z;
  const out: Entry[] = [];
  const add = (e: Entry) => inside(e.day) && out.push(e);
  const log = (id: string, at: number, title: string, pillars: Pillar[], more: Partial<Entry> = {}) =>
    add({ key: `log:${id}`, from: 'log', id, title, type: 'event', pillars, on: ['weekly', 'calendar'], day: dayKey(at), done: true, tick: false, ...more });

  for (const i of Object.values(r.item)) add(itemEntry(i));
  for (const t of Object.values(r.task)) {
    const base = { key: `task:${t.id}`, from: 'task' as const, id: t.id, title: t.title, pillars: ['career'] as Pillar[], done: !!t.doneAt, tick: true };
    if (t.horizon === 'daily') add({ ...base, type: 'task', on: ['todo', 'weekly'], day: t.due });
    // Sprints and monthly deliverables fall due on the last day of their period.
    else add({ ...base, type: 'deadline', on: ['weekly', 'calendar', 'rundown'], day: dayKey(addDays(periodOf(t.horizon, fromDayKey(t.due)).end, -1)), note: t.horizon === 'biweekly' ? 'Sprint' : 'Monthly deliverable' });
  }
  for (const t of Object.values(r.tx)) {
    if (t.direction === 'out' && (t.category === 'bills' || t.category === 'rent')) log(t.id, t.at, `Paid ${t.party}`, ['money'], { on: ['calendar'], secret: true });
  }
  for (const b of expectedBills(Object.values(r.tx), now)) {
    add({ key: `bill:${b.party}`, from: 'bill', id: b.party, title: `${b.party} is likely due`, type: 'deadline', pillars: ['money'], on: ['weekly', 'calendar', 'rundown'], day: b.day, done: false, tick: false, secret: true });
  }
  for (const i of Object.values(r.idea)) if (i.launchedAt) log(i.id, i.launchedAt, `Launched ${i.title}`, ['ceo'], { on: ['calendar'] });

  const learned = new Set<string>();
  for (const v of Object.values(r.voice)) {
    learned.add(dayKey(v.at));
    log(v.id, v.at, v.title, ['academics'], { on: ['calendar'], start: minutesOf(v.at) });
  }
  if (s.reminders.recap) {
    const first = Math.max(+startOfDay(from), +startOfDay(now));
    for (let d = new Date(first); +d < +to; d = addDays(d, 1)) {
      const day = dayKey(d);
      if (!learned.has(day)) add({ key: `recap:${day}`, from: 'recap', id: day, title: 'Teach yourself', type: 'event', pillars: ['academics'], on: ['daily', 'calendar'], day, start: 1200, end: 1215, done: false, tick: false });
    }
  }
  for (const m of Object.values(r.meeting)) log(m.id, m.at, `${m.club} meeting`, ['social'], { note: m.note || undefined });
  for (const p of Object.values(r.picnic)) log(p.id, p.at, p.title, ['social'], { note: p.place || undefined });

  let lastPost = 0;
  for (const p of Object.values(r.post)) {
    lastPost = Math.max(lastPost, p.at);
    // A post that came from the content tracker is already here as that piece.
    if (!p.contentId) log(p.id, p.at, `Posted: ${p.topic}`, ['content'], { on: ['calendar'] });
  }
  const due = nextPostDue(lastPost || undefined, now);
  const booked = Object.values(r.content).some((c) => c.stage === 'scheduled' && c.date && c.date >= dayKey(now));
  if (!booked) add({ key: 'postdue', from: 'postdue', id: 'postdue', title: 'LinkedIn post due', type: 'deadline', pillars: ['content', 'social'], on: ['weekly', 'calendar', 'rundown'], day: dayKey(+due < +now ? now : due), done: false, tick: false });
  for (const c of Object.values(r.content)) if (c.date) add(contentEntry(c));
  for (const o of Object.values(r.opportunity)) if (o.deadline) add(opportunityEntry(o));

  for (const g of Object.values(r.gevent)) {
    const first = g.allDay ? g.startDay! : dayKey(g.start);
    // The end is exclusive, so an event that stops at midnight does not touch the next day.
    const last = g.allDay ? dayKey(addDays(fromDayKey(g.endDay!), -1)) : dayKey(Math.max(g.start, g.end - 1));
    for (let d = first, n = 0; d <= last && n < 62; d = dayKey(addDays(fromDayKey(d), 1)), n++) {
      add({
        key: `google:${g.id}:${d}`, from: 'google', id: g.id, title: g.title, type: 'event', pillars: [], on: ['daily', 'weekly', 'calendar', 'rundown'], day: d,
        start: g.allDay ? undefined : d === first ? minutesOf(g.start) : 0, end: g.allDay ? undefined : d === last ? minutesOf(g.end) || 1440 : 1440, note: 'Google Calendar', done: false, tick: false, secret: true,
      });
    }
  }
  return out.sort(byTime);
}

export const byTime = (a: Entry, b: Entry) => a.day.localeCompare(b.day) || (a.start ?? -1) - (b.start ?? -1) || Number(a.done) - Number(b.done) || a.title.localeCompare(b.title);

export type Progress = { done: number; total: number; pct: number };
/** Counts what can be ticked. Events and things already logged never move the ring. */
export function progressOf(entries: Entry[]): Progress {
  const mine = entries.filter((e) => e.tick);
  const done = mine.filter((e) => e.done).length;
  // Rounded down, so 100% always means every single one.
  return { done, total: mine.length, pct: mine.length ? Math.floor((done / mine.length) * 100) : 0 };
}

/** Quick to-dos from earlier days that were never ticked. */
export const overdueItems = (items: Item[], now: Date) => items.filter((i) => i.type === 'task' && !i.doneAt && i.date < dayKey(now)).sort((a, b) => a.date.localeCompare(b.date));

const at12 = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`;
const half = (m: number) => (m % 1440 < 720 ? 'AM' : 'PM');
export const timeOf = (m: number) => `${at12(m)} ${half(m)}`;
export function timeRange(start?: number, end?: number): string {
  if (start === undefined) return '';
  if (end === undefined || end <= start) return timeOf(start);
  return half(start) === half(end) ? `${at12(start)} to ${timeOf(end)}` : `${timeOf(start)} to ${timeOf(end)}`;
}
