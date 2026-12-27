import { limitStates } from '../lib/finance';
import { newId } from '../lib/id';
import { parseMpesa, splitMessages, tagFor } from '../lib/mpesa';
import { planReminders } from '../lib/reminders';
import { rollForward } from '../lib/tasks';
import { overdueItems } from '../lib/agenda';
import { addDays, dayKey, fromDayKey } from '../lib/time';
import { health } from '../platform/health';
import { notifyNow, syncReminders } from '../platform/notify';
import { hasSms, readSms } from '../platform/sms';
import { retireTools, syncConnections } from './connections';
import { all, saveAll, saveSettings, settings, useData } from './store';
import type { Tx, WellnessDay } from './types';

/** Adds M-Pesa messages to the ledger, skipping any already there. */
export async function importMpesa(messages: { body: string; at: number }[], source: 'sms' | 'paste'): Promise<{ added: Tx[]; repeats: number; unread: number }> {
  const rules = useData.getState().data.rule;
  const seen = new Set(all('tx').map((t) => t.code).filter(Boolean));
  const before = limitStates(all('tx'), settings(), new Date());
  const added: Tx[] = [];
  let repeats = 0;
  let unread = 0;
  for (const m of messages) {
    const p = parseMpesa(m.body, m.at);
    if (!p) {
      unread++;
      continue;
    }
    const code = p.code ?? `${p.direction}:${p.amount}:${p.party}:${dayKey(p.at)}`;
    if (seen.has(code)) {
      repeats++;
      continue;
    }
    seen.add(code);
    added.push({ id: newId(), code, direction: p.direction, amount: p.amount, fee: p.fee, party: p.party, at: p.at, balance: p.balance, source, ...tagFor(p, rules) });
  }
  await saveAll('tx', added);
  await warnIfOver(before);
  return { added, repeats, unread };
}
export const importPaste = (text: string) => importMpesa(splitMessages(text).map((body) => ({ body, at: Date.now() })), 'paste');

/** Speaks up once, at the moment a limit is crossed. The wording gives nothing away on a lock screen. */
export async function warnIfOver(before: ReturnType<typeof limitStates>) {
  for (const l of limitStates(all('tx'), settings(), new Date())) {
    if (l.over && !before.find((b) => b.span === l.span)?.over) {
      await notifyNow(`limit-${l.span}`, 'A gentle nudge', `You have gone past your ${l.span === 'daily' ? 'daily' : 'weekly'} treat limit.`);
    }
  }
}

export async function syncSms() {
  const s = settings();
  if (!s.smsImport || !(await hasSms())) return;
  const until = Date.now();
  const messages = await readSms(s.smsSyncedAt);
  await importMpesa(messages, 'sms');
  // A full batch means there may be more, so carry on from the last one read next time.
  await saveSettings({ smsSyncedAt: messages.length >= 2000 ? messages[messages.length - 1]!.at : until });
}

export const blankDay = (id: string): WellnessDay => ({ id, waterMl: 0, vitamins: {}, meals: [], treats: 0 });
export const wellnessOn = (id: string): WellnessDay => useData.getState().data.wellness[id] ?? blankDay(id);

/** Refreshes steps and calories for the last seven days, since watches often sync late. */
export async function syncHealth() {
  if (!settings().healthSync) return;
  const now = new Date();
  const fresh: { id: string; steps: number; calories: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const id = dayKey(addDays(now, -i));
    const from = fromDayKey(id);
    const to = i === 0 ? now : addDays(from, 1);
    fresh.push({ id, ...(await health.read(from, to)) });
  }
  // Merge after every read has finished, so water logged meanwhile is kept.
  await saveAll('wellness', fresh.map((f) => ({ ...wellnessOn(f.id), ...f })));
}

export const refreshReminders = () => syncReminders(planReminders(settings(), Math.max(0, ...all('post').map((p) => p.at)) || undefined, new Date(), all('opportunity')));

export async function rollover() {
  if (!settings().autoRollover) return;
  const tasks = all('task');
  await saveAll('task', (['daily', 'biweekly', 'monthly'] as const).flatMap((h) => rollForward(tasks, h, new Date())));
  await bringForward();
}

/** Moves unfinished quick to-dos from earlier days to today. */
export async function bringForward() {
  const now = new Date();
  await saveAll('item', overdueItems(all('item'), now).map((i) => ({ ...i, date: dayKey(now), start: undefined, end: undefined, updatedAt: +now })));
}

/** Everything that catches up when the planner opens or comes back to the front. */
export async function catchUp() {
  await retireTools().catch(() => {});
  const jobs = [rollover, syncSms, syncHealth, refreshReminders, syncConnections];
  // Independent of each other: a refused health permission must not stop the ledger.
  await Promise.allSettled(jobs.map((j) => j()));
}
