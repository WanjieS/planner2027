import { DEFAULT_SETTINGS, type Task, type Tx } from '../../data/types';
import { goalAlignment, kes, ledgerTotals, limitStates, parseAmount, savedSoFar, ventureTotals } from '../finance';
import { parseMpesa, splitMessages, tagFor, ruleId } from '../mpesa';
import { introNote, NOTE_LIMIT } from '../outreach';
import { nextPostDue, planReminders } from '../reminders';
import { streakOf } from '../streak';
import { DAILY_MAX, leftBehind, rollForward } from '../tasks';
import { daysIn, dayKey, periodOf, periodTitle, semesterOf, shiftPeriod, TIMEFRAMES } from '../time';
import { guessTopic, toWave } from '../voice';

const at = (y: number, m: number, d: number, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi);

describe('M-Pesa messages', () => {
  const cases: [string, string, object][] = [
    ['received', 'TAB1CD2EF3 Confirmed.You have received Ksh1,500.00 from JANE WANJIRU 0712345678 on 12/1/27 at 3:45 PM  New M-PESA balance is Ksh3,200.50.', { kind: 'received', direction: 'in', amount: 1500, party: 'Jane Wanjiru', balance: 3200.5, at: +at(2027, 1, 12, 15, 45) }],
    ['sent', 'TAB1CD2EF4 Confirmed. Ksh500.00 sent to BRIAN OTIENO 0798765432 on 1/2/27 at 12:05 AM. New M-PESA balance is Ksh2,700.00. Transaction cost, Ksh7.00. Amount you can transact within the day is 499,500.00.', { kind: 'sent', direction: 'out', amount: 500, fee: 7, party: 'Brian Otieno', balance: 2700, at: +at(2027, 2, 1, 0, 5) }],
    ['paybill', 'TAB1CD2EF5 Confirmed. Ksh1,000.00 sent to KPLC PREPAID for account 14123456789 on 3/3/27 at 8:10 PM New M-PESA balance is Ksh900.00. Transaction cost, Ksh0.00.', { kind: 'paybill', amount: 1000, fee: 0, party: 'Kplc Prepaid' }],
    ['till', 'TAB1CD2EF6 Confirmed. Ksh250.00 paid to NAIVAS SUPERMARKET. on 3/3/27 at 6:00 PM.New M-PESA balance is Ksh650.00. Transaction cost, Ksh0.00.', { kind: 'till', amount: 250, party: 'Naivas Supermarket' }],
    ['withdraw', 'TAB1CD2EF7 Confirmed.on 4/3/27 at 9:15 AMWithdraw Ksh2,000.00 from 123456 - MAMA SHIRO SHOP New M-PESA balance is Ksh100.00. Transaction cost, Ksh29.00.', { kind: 'withdraw', amount: 2000, fee: 29, party: 'Mama Shiro Shop', at: +at(2027, 3, 4, 9, 15) }],
    ['deposit', 'TAB1CD2EF8 Confirmed. On 5/3/27 at 1:00 PM Give Ksh3,000.00 cash to MAMA SHIRO SHOP New M-PESA balance is Ksh3,100.00.', { kind: 'deposit', direction: 'in', amount: 3000 }],
    ['airtime', 'TAB1CD2EF9 confirmed.You bought Ksh50.00 of airtime on 5/3/27 at 2:00 PM.New M-PESA balance is Ksh3,050.00.', { kind: 'airtime', amount: 50 }],
    ['to savings', 'TAB1CD2EG1 Confirmed.Ksh5,000.00 transferred to M-Shwari account on 6/3/27 at 7:00 AM. M-PESA balance is Ksh10.00 .New M-Shwari saving account balance is Ksh25,000.00.', { kind: 'to-savings', direction: 'out', amount: 5000, balance: 10 }],
    ['from savings', 'TAB1CD2EG2 Confirmed.Ksh1,000.00 transferred from M-Shwari account on 6/3/27 at 7:30 AM. M-PESA balance is Ksh1,010.00.', { kind: 'from-savings', direction: 'in', amount: 1000 }],
    ['the wording in the spec', 'MPESA Confirmation: Sent KES 300 to Peter Kamau', { kind: 'sent', direction: 'out', amount: 300, party: 'Peter Kamau' }],
    ['the wording in the spec, received', 'MPESA Confirmation: Received KES 800 from Peter Kamau', { kind: 'received', direction: 'in', amount: 800, party: 'Peter Kamau' }],
  ];
  test.each(cases)('reads %s', (_n, text, want) => expect(parseMpesa(text)).toMatchObject(want));

  test.each([
    'Failed. You have insufficient funds in your M-PESA account to send Ksh500.00 to JOHN.',
    'TAB1CD2EH1 Confirmed. Fuliza M-PESA amount is Ksh 300.00. Access Fee charged Ksh 3.00.',
    'Congratulations! You have received Ksh10,000.00 from Safaricom. Call now to claim.',
    'Hi, I sent you Ksh500 to buy lunch',
    '',
  ])('ignores %s', (t) => expect(parseMpesa(t)).toBeNull());

  test('splits several pasted messages', () => {
    const joined = cases.slice(0, 4).map((c) => c[1]).join('\n');
    expect(splitMessages(joined).map((m) => parseMpesa(m)?.code)).toEqual(['TAB1CD2EF3', 'TAB1CD2EF4', 'TAB1CD2EF5', 'TAB1CD2EF6']);
  });

  test('tags by shop, and learns from corrections', () => {
    const p = { kind: 'till' as const, direction: 'out' as const, party: 'Naivas Supermarket' };
    expect(tagFor(p, {})).toEqual({ category: 'food', scope: 'personal', essential: true });
    const id = ruleId(p.party, 'out');
    expect(tagFor(p, { [id]: { id, category: 'business', scope: 'business', essential: true } }).scope).toBe('business');
  });
});

const tx = (o: Partial<Tx>): Tx => ({ id: Math.random().toString(), direction: 'out', amount: 100, fee: 0, party: 'x', category: 'fun', scope: 'personal', essential: false, at: +at(2027, 7, 2, 12), source: 'manual', ...o });

describe('money', () => {
  test('savings are not spending and withdrawals from savings come back out', () => {
    const txs = [tx({ category: 'savings', amount: 900 }), tx({ category: 'savings', direction: 'in', amount: 200 }), tx({ amount: 50, fee: 5 }), tx({ direction: 'in', category: 'income', amount: 1000 })];
    expect(savedSoFar(txs, { openingSavings: 100 })).toBe(800);
    expect(ledgerTotals(txs, periodOf('daily', at(2027, 7, 2)))).toMatchObject({ income: 1000, spent: 55, nonEssential: 50 });
  });
  test('alignment follows the year', () => {
    expect(goalAlignment(0, 500_000, at(2026, 12, 27)).score).toBeNull();
    expect(goalAlignment(250_000, 500_000, at(2027, 7, 2, 12)).score).toBe(100);
    expect(goalAlignment(125_000, 500_000, at(2027, 7, 2, 12)).score).toBe(50);
    expect(goalAlignment(500_000, 500_000, at(2028, 3, 1)).score).toBe(100);
  });
  test('limits watch non-essential personal spending only', () => {
    const s = { dailyLimit: 150, weeklyLimit: 1000 };
    const txs = [tx({ amount: 100 }), tx({ amount: 60 }), tx({ amount: 900, essential: true }), tx({ amount: 900, scope: 'business' })];
    expect(limitStates(txs, s, at(2027, 7, 2, 20)).map((l) => [l.spent, l.over])).toEqual([[160, true], [160, false]]);
  });
  test('venture profit joins manual entries and tagged M-Pesa', () => {
    const e = (type: 'capital' | 'direct' | 'overhead' | 'revenue', amount: number) => ({ id: type, ideaId: 'v', type, amount, at: 1, note: '' });
    expect(ventureTotals('v', [e('capital', 500), e('direct', 40), e('overhead', 10), e('revenue', 100)], [tx({ ventureId: 'v', direction: 'in', amount: 50 }), tx({ ventureId: 'v', amount: 20, fee: 1 })])).toMatchObject({ capital: 500, revenue: 150, gross: 110, net: 79 });
  });
  test('amounts in and out', () => {
    expect([parseAmount('1,500'), parseAmount('20k'), parseAmount('KES 1.5m'), parseAmount('-4'), parseAmount('abc'), parseAmount('0')]).toEqual([1500, 20000, 1500000, null, null, null]);
    expect([kes(1234567), kes(-20.5)]).toEqual(['KES 1,234,567', '-KES 20.50']);
  });
});

describe('time', () => {
  test('every period holds its own start and neighbours touch without gaps', () => {
    for (const tf of TIMEFRAMES)
      for (let i = 0; i < 400; i += 7) {
        const d = new Date(2026, 9, 1 + i, 15);
        const p = periodOf(tf, d);
        expect(+p.start <= +d && +d < +p.end).toBe(true);
        expect(+shiftPeriod(p, 1).start).toBe(+p.end);
        expect(+shiftPeriod(p, -1).end).toBe(+p.start);
      }
  });
  test('labels and semesters', () => {
    expect(periodTitle(periodOf('weekly', at(2026, 12, 30)), at(2026, 12, 27))).toBe('28 Dec to 3 Jan');
    expect(daysIn(periodOf('biweekly', at(2027, 1, 5)))).toHaveLength(14);
    expect(semesterOf(at(2027, 9, 1)).key).toBe('2027-S3');
  });
});

describe('tasks', () => {
  const t = (o: Partial<Task>): Task => ({ id: Math.random().toString(), title: 't', horizon: 'daily', due: '2027-03-01', rolled: 0, steps: [], createdAt: 0, ...o });
  const now = at(2027, 3, 3, 9);
  test('rolls only unfinished past tasks and stops at five', () => {
    const today = [1, 2, 3].map(() => t({ due: '2027-03-03' }));
    const old = [1, 2, 3, 4].map((n) => t({ due: `2027-02-0${n}` }));
    const all = [...today, ...old, t({ doneAt: 1 }), t({ horizon: 'monthly', due: '2027-02-01' })];
    expect(leftBehind(all, 'daily', now)).toHaveLength(4);
    const rolled = rollForward(all, 'daily', now);
    expect(rolled).toHaveLength(DAILY_MAX - 3);
    expect(rolled[0]).toMatchObject({ due: '2027-03-03', rolled: 1, id: old[0]!.id });
    expect(rollForward(all, 'monthly', now)[0]!.due).toBe('2027-03-01');
  });
});

describe('the rest', () => {
  test('streak survives until the day is over', () => {
    const days = [1, 2, 3, 5, 6].map((d) => +at(2027, 5, d, 20));
    expect(streakOf(days, at(2027, 5, 7, 9))).toEqual({ days: 2, doneToday: false, best: 3 });
    expect(streakOf(days, at(2027, 5, 8, 9)).days).toBe(0);
  });
  test('reminders: recap at 8 PM, posts every 14 days, all ahead of now', () => {
    const now = at(2027, 1, 20, 12);
    const plan = planReminders(DEFAULT_SETTINGS, +at(2027, 1, 1, 18), now);
    expect(plan.find((p) => p.id === 'recap')).toMatchObject({ title: 'Time to teach yourself!', daily: { hour: 20, minute: 0 } });
    const posts = plan.flatMap((p) => ('at' in p ? [p.at] : []));
    expect(posts.map(dayKey).slice(0, 2)).toEqual(['2027-01-21', '2027-02-04']);
    expect(posts.every((p) => +p > +now)).toBe(true);
    expect(dayKey(nextPostDue(+at(2027, 1, 1, 18), now))).toBe('2027-01-15');
  });
  test('intro notes fit LinkedIn', () => {
    const long = { name: 'Alexandria Montgomery', role: 'engineering director', industry: 'agricultural technology and climate finance', interest: 'satellite crop insurance for smallholder farmers in East Africa', me: 'Collins' };
    for (let v = 0; v < 4; v++) {
      expect(introNote(long, v).length).toBeLessThanOrEqual(NOTE_LIMIT);
      expect(introNote({ name: '', role: '', industry: '', interest: '', me: '' }, v)).not.toMatch(/undefined| {2}|, ,/);
    }
  });
  test('waveform and topic', () => {
    expect(toWave([])).toHaveLength(48);
    expect(toWave(Array(1000).fill(0.5))).toEqual(Array(48).fill(0.5));
    expect(guessTopic('We trained a neural model on a dataset')).toBe('AI/ML');
    expect(guessTopic('Lunch was nice')).toBe('General');
  });
});
