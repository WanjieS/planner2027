import type { Settings, Tx, VentureEntry } from '../data/types';
import { type Period, inPeriod, periodOf } from './time';

export const GOAL_YEAR = 2027;

/** Money that went out and is gone. Moving money into savings is not spending. */
export const isSpend = (t: Tx) => t.direction === 'out' && t.category !== 'savings';
export const isIncome = (t: Tx) => t.direction === 'in' && t.category !== 'savings';
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function ledgerTotals(txs: Tx[], p: Period) {
  const here = txs.filter((t) => inPeriod(p, t.at));
  const income = sum(here.filter(isIncome).map((t) => t.amount));
  const spent = sum(here.filter(isSpend).map((t) => t.amount)) + sum(here.map((t) => t.fee));
  const treats = sum(here.filter((t) => isSpend(t) && !t.essential && t.scope === 'personal').map((t) => t.amount));
  return { income, spent, nonEssential: treats, count: here.length };
}

/** Savings set aside for the goal: what was there at the start plus every move into or out of savings. */
export function savedSoFar(txs: Tx[], s: Pick<Settings, 'openingSavings'>): number {
  return s.openingSavings + sum(txs.filter((t) => t.category === 'savings').map((t) => (t.direction === 'out' ? t.amount : -t.amount)));
}

/**
 * How closely savings follow a straight line from zero on 1 January to the target on 31 December.
 * Null before the goal year starts, when there is nothing to be behind on.
 */
export function goalAlignment(saved: number, target: number, now: Date): { score: number | null; expected: number; monthlyNeeded: number } {
  const start = +new Date(GOAL_YEAR, 0, 1);
  const end = +new Date(GOAL_YEAR + 1, 0, 1);
  const left = Math.max(0, target - saved);
  if (+now < start) return { score: null, expected: 0, monthlyNeeded: left / 12 };
  const elapsed = Math.min(1, (+now - start) / (end - start));
  const expected = target * elapsed;
  const monthsLeft = Math.max(1, (1 - elapsed) * 12);
  const score = expected <= 0 ? 100 : Math.max(0, Math.min(100, Math.round((saved / expected) * 100)));
  return { score, expected, monthlyNeeded: left / monthsLeft };
}

export type LimitState = { span: 'daily' | 'weekly'; spent: number; limit: number; over: boolean };

export function limitStates(txs: Tx[], s: Pick<Settings, 'dailyLimit' | 'weeklyLimit'>, now: Date): LimitState[] {
  return (['daily', 'weekly'] as const).map((span) => {
    const limit = span === 'daily' ? s.dailyLimit : s.weeklyLimit;
    const spent = ledgerTotals(txs, periodOf(span, now)).nonEssential;
    return { span, spent, limit, over: limit > 0 && spent > limit };
  });
}

export function ventureTotals(ideaId: string, entries: VentureEntry[], txs: Tx[], p?: Period) {
  const e = entries.filter((x) => x.ideaId === ideaId && (!p || inPeriod(p, x.at)));
  const t = txs.filter((x) => x.ventureId === ideaId && (!p || inPeriod(p, x.at)));
  const of = (type: VentureEntry['type']) => sum(e.filter((x) => x.type === type).map((x) => x.amount));
  const revenue = of('revenue') + sum(t.filter((x) => x.direction === 'in').map((x) => x.amount));
  const direct = of('direct');
  const overhead = of('overhead') + sum(t.filter((x) => x.direction === 'out').map((x) => x.amount + x.fee));
  return { capital: of('capital'), revenue, direct, overhead, spent: direct + overhead, gross: revenue - direct, net: revenue - direct - overhead };
}

export function kes(n: number): string {
  const whole = Math.abs(n % 1) < 0.005;
  const s = Math.abs(n).toFixed(whole ? 0 : 2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${n < 0 ? '-' : ''}KES ${s}`;
}

export function kesShort(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const trim = (x: number) => x.toFixed(1).replace(/\.0$/, '');
  if (a >= 1e6) return `${sign}${trim(a / 1e6)}M`;
  if (a >= 1e3) return `${sign}${trim(a / 1e3)}k`;
  return `${sign}${Math.round(a)}`;
}

/** Reads what people type: "1,500", "20k", "1.5m". Returns null when it is not a positive amount. */
export function parseAmount(s: string): number | null {
  const m = s.trim().toLowerCase().replace(/^(kes|ksh)\s*/, '').replace(/[,\s]/g, '').match(/^(\d+(?:\.\d+)?)([km])?$/);
  if (!m) return null;
  const n = Math.round(+m[1]! * (m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1) * 100) / 100;
  return n > 0 && n < 1e10 ? n : null;
}
