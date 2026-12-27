/** The horizontal axis of the planner: five timeframes, all computed in the phone's local time. */
export const TIMEFRAMES = ['daily', 'weekly', 'biweekly', 'monthly', 'yearly'] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

export const TIMEFRAME_LABEL: Record<Timeframe, string> = {
  daily: 'Day',
  weekly: 'Week',
  biweekly: 'Fortnight',
  monthly: 'Month',
  yearly: 'Year',
};

/** Fortnights are counted from the Monday of the week that contains 1 Jan 2027. */
const FORTNIGHT_EPOCH = new Date(2026, 11, 28);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const monthName = (m: number) => MONTHS[m]!;
export const shortMonth = (m: number) => MONTHS[m]!.slice(0, 3);
export const weekdayName = (d: Date) => WEEKDAYS[d.getDay()]!;

export function startOfDay(d: Date | number): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  // Calendar arithmetic, not +24h, so days stay aligned where clocks change.
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
}

/** Whole calendar days from a to b. */
export function dayDiff(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);
}

export function startOfWeek(d: Date): Date {
  const x = startOfDay(d);
  return addDays(x, -((x.getDay() + 6) % 7));
}

export function dayKey(d: Date | number): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

export type Period = { tf: Timeframe; start: Date; /** exclusive */ end: Date; key: string };

export function periodOf(tf: Timeframe, date: Date): Period {
  let start: Date;
  let end: Date;
  switch (tf) {
    case 'daily':
      start = startOfDay(date);
      end = addDays(start, 1);
      break;
    case 'weekly':
      start = startOfWeek(date);
      end = addDays(start, 7);
      break;
    case 'biweekly': {
      const n = Math.floor(dayDiff(FORTNIGHT_EPOCH, date) / 14);
      start = addDays(FORTNIGHT_EPOCH, n * 14);
      end = addDays(start, 14);
      break;
    }
    case 'monthly':
      start = new Date(date.getFullYear(), date.getMonth(), 1);
      end = new Date(date.getFullYear(), date.getMonth() + 1, 1);
      break;
    case 'yearly':
      start = new Date(date.getFullYear(), 0, 1);
      end = new Date(date.getFullYear() + 1, 0, 1);
      break;
  }
  return { tf, start, end, key: dayKey(start) };
}

export function shiftPeriod(p: Period, by: number): Period {
  const s = p.start;
  switch (p.tf) {
    case 'daily':
      return periodOf('daily', addDays(s, by));
    case 'weekly':
      return periodOf('weekly', addDays(s, 7 * by));
    case 'biweekly':
      return periodOf('biweekly', addDays(s, 14 * by));
    case 'monthly':
      return periodOf('monthly', new Date(s.getFullYear(), s.getMonth() + by, 1));
    case 'yearly':
      return periodOf('yearly', new Date(s.getFullYear() + by, 0, 1));
  }
}

export const inPeriod = (p: Period, at: number | Date) => {
  const t = +at;
  return t >= +p.start && t < +p.end;
};

export function daysIn(p: Period): Date[] {
  const n = dayDiff(p.start, p.end);
  return Array.from({ length: n }, (_, i) => addDays(p.start, i));
}

export function periodTitle(p: Period, now = new Date()): string {
  const s = p.start;
  const last = addDays(p.end, -1);
  switch (p.tf) {
    case 'daily': {
      const d = dayDiff(now, s);
      if (d === 0) return 'Today';
      if (d === -1) return 'Yesterday';
      if (d === 1) return 'Tomorrow';
      return weekdayName(s);
    }
    case 'weekly':
    case 'biweekly':
      return s.getMonth() === last.getMonth()
        ? `${s.getDate()} to ${last.getDate()} ${shortMonth(s.getMonth())}`
        : `${s.getDate()} ${shortMonth(s.getMonth())} to ${last.getDate()} ${shortMonth(last.getMonth())}`;
    case 'monthly':
      return monthName(s.getMonth());
    case 'yearly':
      return String(s.getFullYear());
  }
}

export function periodSubtitle(p: Period, now = new Date()): string {
  const s = p.start;
  const current = inPeriod(p, now);
  switch (p.tf) {
    case 'daily':
      return `${weekdayName(s)} ${s.getDate()} ${monthName(s.getMonth())} ${s.getFullYear()}`;
    case 'weekly':
      return current ? `This week, ${s.getFullYear()}` : `Week of ${s.getDate()} ${monthName(s.getMonth())}`;
    case 'biweekly':
      return current ? 'This two-week sprint' : `Two weeks from ${s.getDate()} ${monthName(s.getMonth())}`;
    case 'monthly':
      return String(s.getFullYear());
    case 'yearly':
      return current ? 'This year' : 'The whole year';
  }
}

export function clock(at: number | Date): string {
  const d = new Date(at);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** University semesters here run January to April, May to August, September to December. */
export function semesterOf(d: Date): { key: string; label: string; start: Date; end: Date } {
  const i = Math.floor(d.getMonth() / 4);
  const y = d.getFullYear();
  return {
    key: `${y}-S${i + 1}`,
    label: ['Jan to Apr', 'May to Aug', 'Sep to Dec'][i]!,
    start: new Date(y, i * 4, 1),
    end: new Date(y, i * 4 + 4, 1),
  };
}

export type Bucket = { label: string; long: string; start: Date; end: Date };

/** Cuts a period into the bars of a chart: days, then weeks of a month, then months of a year. */
export function bucketsOf(p: Period): Bucket[] {
  if (p.tf === 'yearly')
    return Array.from({ length: 12 }, (_, m) => {
      const y = p.start.getFullYear();
      return { label: MONTHS[m]![0]!, long: MONTHS[m]!, start: new Date(y, m, 1), end: new Date(y, m + 1, 1) };
    });
  if (p.tf === 'monthly') {
    const out: Bucket[] = [];
    for (let s = p.start; +s < +p.end; s = addDays(s, 7)) {
      const e = new Date(Math.min(+addDays(s, 7), +p.end));
      const label = `${s.getDate()}-${addDays(e, -1).getDate()}`;
      out.push({ label, long: `${label} ${monthName(s.getMonth())}`, start: s, end: e });
    }
    return out;
  }
  return daysIn(p).map((d) => ({ label: weekdayName(d)[0]!, long: `${weekdayName(d)} ${d.getDate()} ${shortMonth(d.getMonth())}`, start: d, end: addDays(d, 1) }));
}

/** When something is logged on a page: now if the page is current, otherwise midday on its first day. */
export const stampFor = (p: Period, now = new Date()) => (inPeriod(p, now) ? +now : +new Date(p.start.getFullYear(), p.start.getMonth(), p.start.getDate(), 12));
