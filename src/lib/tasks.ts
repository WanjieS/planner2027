import type { Horizon, Task } from '../data/types';
import { periodOf } from './time';

export const DAILY_MAX = 5;

export const currentDue = (h: Horizon, now: Date) => periodOf(h, now).key;

/** Unfinished tasks whose day, sprint or month has already ended. */
export function leftBehind(tasks: Task[], h: Horizon, now: Date): Task[] {
  const due = currentDue(h, now);
  return tasks.filter((t) => t.horizon === h && !t.doneAt && t.due < due).sort((a, b) => a.due.localeCompare(b.due) || a.createdAt - b.createdAt);
}

export function roomFor(tasks: Task[], h: Horizon, due: string): number {
  if (h !== 'daily') return Infinity;
  return Math.max(0, DAILY_MAX - tasks.filter((t) => t.horizon === h && t.due === due).length);
}

/** Moves leftovers into the current period, oldest first, without breaking the five-a-day limit. */
export function rollForward(tasks: Task[], h: Horizon, now: Date): Task[] {
  const due = currentDue(h, now);
  return leftBehind(tasks, h, now)
    .slice(0, roomFor(tasks, h, due))
    .map((t) => ({ ...t, due, rolled: t.rolled + 1 }));
}
