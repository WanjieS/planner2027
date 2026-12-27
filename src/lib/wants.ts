import type { Want } from '../data/types';

export const COOL_DAYS = 3;
const DAY = 86_400_000;

/** A want on hold cannot become an expense until its cooling-off time has passed. */
export const cooling = (w: Want, now: number) => w.kind === 'want' && !!w.coolUntil && w.coolUntil > now;

export function coolingLeft(w: Want, now: number): string {
  const ms = Math.max(0, (w.coolUntil ?? 0) - now);
  if (ms > DAY) return `${Math.ceil(ms / DAY)} days left`;
  const h = Math.ceil(ms / 3_600_000);
  return `${h} ${h === 1 ? 'hour' : 'hours'} left`;
}

export const coolFrom = (now: number) => now + COOL_DAYS * DAY;
export const totalOf = (list: Want[]) => list.filter((w) => !w.boughtAt).reduce((a, w) => a + w.cost, 0);
