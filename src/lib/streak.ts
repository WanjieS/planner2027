import { addDays, dayKey } from './time';

/** Consecutive days ending today, or ending yesterday while today is still open. */
export function streakOf(times: number[], now: Date): { days: number; doneToday: boolean; best: number } {
  const keys = new Set(times.map((t) => dayKey(t)));
  const doneToday = keys.has(dayKey(now));
  let d = doneToday ? now : addDays(now, -1);
  let days = 0;
  while (keys.has(dayKey(d))) {
    days++;
    d = addDays(d, -1);
  }
  let best = 0;
  for (const t of times) {
    let day = new Date(t);
    if (keys.has(dayKey(addDays(day, -1)))) continue;
    let run = 0;
    while (keys.has(dayKey(day))) {
      run++;
      day = addDays(day, 1);
    }
    best = Math.max(best, run);
  }
  return { days, doneToday, best };
}
