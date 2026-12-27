import type { Opportunity, Settings } from '../data/types';
import { addDays, dayKey, fromDayKey, startOfDay } from './time';

export type PlannedReminder = { id: string; title: string; body: string; /** The page a tap opens. */ go?: 'opps' } & (
  | { daily: { hour: number; minute: number } }
  | { weekly: { weekday: number; hour: number; minute: number } }
  | { at: Date }
);

export const POST_EVERY_DAYS = 14;

/** The next time a LinkedIn post is due: 14 days after the last one, at 10:00. */
export function nextPostDue(lastPostAt: number | undefined, now: Date): Date {
  const at = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 10);
  if (!lastPostAt) return at(+at(now) > +now ? now : addDays(now, 1));
  return at(addDays(startOfDay(lastPostAt), POST_EVERY_DAYS));
}

/** Still to be applied to, with a day that has not passed. */
export const toApply = (list: Opportunity[], day: string) => list.filter((o) => o.stage === 'saved' && o.deadline === day);

/**
 * Two nudges on every day that has something to apply to. They are set in advance, so they arrive with
 * the app closed. A phone holds a limited number of alarms, so only the next twelve such days are set,
 * and opening the planner tops them up.
 */
export function applyReminders(list: Opportunity[], hours: Settings['applyHours'], now: Date): PlannedReminder[] {
  const today = dayKey(now);
  const days = [...new Set(list.filter((o) => o.stage === 'saved' && o.deadline && o.deadline >= today).map((o) => o.deadline!))].sort().slice(0, 12);
  return days.flatMap((day): PlannedReminder[] => {
    const n = toApply(list, day).length;
    const d = fromDayKey(day);
    const at = (h: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h);
    const what = n === 1 ? '1 application' : `${n} applications`;
    const first: PlannedReminder = { id: `apply-${day}-1`, title: `${what} to send today`, body: 'Open BLOOM for the link.', go: 'opps', at: at(hours.first) };
    const last: PlannedReminder = { id: `apply-${day}-2`, title: `Last call: ${what} to send`, body: 'There is still time before the day ends.', go: 'opps', at: at(hours.last) };
    const ahead = [first, last].filter((r) => 'at' in r && +r.at > +now);
    if (ahead.length || day !== today) return ahead;
    // Added late in the evening: one more nudge in half an hour, if midnight leaves room for it.
    const soon = new Date(+now + 30 * 60_000);
    return dayKey(soon) === today ? [{ ...last, at: soon }] : [];
  });
}

/**
 * The full set of reminders that should exist on the phone. No phone can repeat an alarm
 * every 14 days, so the next six LinkedIn dates are scheduled and topped up on each unlock.
 */
export function planReminders(s: Settings, lastPostAt: number | undefined, now: Date, opportunities: Opportunity[] = []): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  const r = s.reminders;
  if (r.recap) out.push({ id: 'recap', title: 'Time to teach yourself!', body: 'Record your daily learning summary.', daily: { hour: 20, minute: 0 } });
  if (r.connect) out.push({ id: 'connect', title: `${s.connectTarget} LinkedIn requests today`, body: 'Your LinkedIn notes are ready to write.', daily: { hour: 12, minute: 30 } });
  if (r.vitamins && s.vitamins.length) out.push({ id: 'vitamins', title: 'Vitamin time', body: 'Tick them off once you have taken them.', daily: { hour: 8, minute: 0 } });
  if (r.reading) out.push({ id: 'reading', title: 'Tech horizon', body: 'Pick a paper, a chapter or a talk.', weekly: { weekday: 7, hour: 16, minute: 0 } });
  if (r.post) {
    let due = nextPostDue(lastPostAt, now);
    // Overdue: ask again at the next 10:00 rather than staying silent.
    if (+due <= +now) due = nextPostDue(undefined, now);
    for (let i = 0; i < 6; i++) {
      out.push({ id: `post-${i}`, title: 'Your fortnightly post is due', body: 'Open BLOOM for a prompt to get you started.', at: addDays(due, POST_EVERY_DAYS * i) });
    }
  }
  if (r.apply) out.push(...applyReminders(opportunities, s.applyHours, now));
  return out;
}
