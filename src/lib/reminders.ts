import type { Settings } from '../data/types';
import { addDays, startOfDay } from './time';

export type PlannedReminder = { id: string; title: string; body: string } & (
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

/**
 * The full set of reminders that should exist on the phone. No phone can repeat an alarm
 * every 14 days, so the next six LinkedIn dates are scheduled and topped up on each unlock.
 */
export function planReminders(s: Settings, lastPostAt: number | undefined, now: Date): PlannedReminder[] {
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
  return out;
}
