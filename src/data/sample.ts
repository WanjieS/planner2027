import { newId } from '../lib/id';
import { addDays, dayKey, periodOf } from '../lib/time';
import { importPaste } from './actions';
import { saveAll, saveSettings } from './store';
import type { Content, CrmRecord, GEvent, Item, Opportunity, Task, VoiceNote, WellnessDay } from './types';

/** Made-up data for the browser preview, so every page has something to show. Never runs on a phone. */
export async function seedSample() {
  const now = new Date();
  const ago = (d: number, h = 12) => +new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, h);
  const sms = (d: number, time: string) => `${addDays(now, -d).getDate()}/${addDays(now, -d).getMonth() + 1}/${String(now.getFullYear()).slice(2)} at ${time}`;
  const C = (n: number) => `SAMPLE${String(n).padStart(4, '0')}`;

  await saveSettings({ name: 'Amara', savingsTarget: 500_000, openingSavings: 38_000, vitamins: ['Multivitamin', 'Vitamin D'] });
  await importPaste([
    `${C(1)} Confirmed.You have received Ksh12,000.00 from SAMPLE CLIENT 0700000001 on ${sms(9, '9:05 AM')} New M-PESA balance is Ksh14,310.00.`,
    `${C(2)} Confirmed.Ksh5,000.00 transferred to M-Shwari account on ${sms(8, '7:30 AM')}. M-PESA balance is Ksh9,310.00.`,
    `${C(3)} Confirmed. Ksh1,840.00 paid to SAMPLE SUPERMARKET. on ${sms(6, '6:20 PM')}.New M-PESA balance is Ksh7,470.00. Transaction cost, Ksh0.00.`,
    `${C(4)} Confirmed. Ksh650.00 paid to SAMPLE PIZZA. on ${sms(4, '8:10 PM')}.New M-PESA balance is Ksh6,820.00. Transaction cost, Ksh0.00.`,
    `${C(8)} Confirmed. Ksh1,500.00 sent to KPLC PREPAID for account 14123456789 on ${sms(25, '8:10 PM')} New M-PESA balance is Ksh2,310.00. Transaction cost, Ksh0.00.`,
    `${C(5)} Confirmed. Ksh200.00 sent to SAMPLE MATATU SACCO for account 12 on ${sms(1, '7:45 AM')} New M-PESA balance is Ksh6,620.00. Transaction cost, Ksh0.00.`,
    `${C(6)} Confirmed.You have received Ksh3,500.00 from SAMPLE FRIEND 0700000002 on ${sms(0, '12:15 AM')} New M-PESA balance is Ksh10,120.00.`,
    `${C(7)} Confirmed. Ksh420.00 paid to SAMPLE CAFE. on ${sms(0, '12:30 AM')}.New M-PESA balance is Ksh9,700.00. Transaction cost, Ksh0.00.`,
  ].join('\n'));

  const venture = newId();
  await saveAll('idea', [
    { id: venture, title: 'Campus Print Corner', pitch: 'Cheap printing next to the library, paid by M-Pesa before you arrive.', tags: ['campus'], capitalNeeded: 45_000, scores: { demand: 5, edge: 4, effort: 3, love: 4 }, notes: [], createdAt: ago(80), launchedAt: ago(60) },
    { id: newId(), title: 'Mama Mboga stock app', pitch: 'Tells stall owners what to restock before they run out.', tags: ['agri-tech'], capitalNeeded: 20_000, scores: { demand: 4, edge: 4, effort: 2, love: 5 }, notes: [{ id: newId(), text: 'Ask three stalls at the market on Saturday', tone: 0 }], createdAt: ago(12) },
    { id: newId(), title: 'Thrift atelier', pitch: 'Mended and tailored second-hand pieces, one small drop a month.', tags: ['fashion'], capitalNeeded: 8_000, scores: { demand: 3, edge: 3, effort: 5, love: 5 }, notes: [], createdAt: ago(3) },
  ]);
  const entry = (type: 'capital' | 'direct' | 'overhead' | 'revenue', amount: number, d: number, note: string) => ({ id: newId(), ideaId: venture, type, amount, at: ago(d), note });
  await saveAll('entry', [entry('capital', 45_000, 60, 'Printer and paper'), entry('revenue', 9_200, 40, 'October jobs'), entry('direct', 2_600, 38, 'Toner'), entry('revenue', 12_400, 12, 'Exam week'), entry('overhead', 3_000, 10, 'Table rent'), entry('revenue', 2_300, 0, 'Morning jobs'), entry('direct', 700, 0, 'Paper')]);

  const task = (title: string, horizon: Task['horizon'], due: string, done = false, steps: string[] = []): Task => ({ id: newId(), title, horizon, due, doneAt: done ? ago(0, 9) : undefined, rolled: 0, steps: steps.map((t, i) => ({ id: newId(), title: t, done: i === 0 })), createdAt: ago(1) + Math.random() * 1000 });
  const today = dayKey(now);
  await saveAll('task', [
    task('Send internship application', 'daily', today, true), task('Finish fraud model notebook', 'daily', today), task('Review two pull requests', 'daily', today), task('Email Rotaract about January', 'daily', today),
    task('Tidy up my CV', 'daily', dayKey(addDays(now, -1))),
    task('Ship portfolio case study', 'biweekly', periodOf('biweekly', now).key), task('Practise ten SQL problems', 'biweekly', periodOf('biweekly', now).key, true),
    task('Cloud practitioner exam', 'monthly', periodOf('monthly', now).key, false, ['Book the date', 'Two mock exams', 'Sit the exam']),
  ]);

  const wave = Array.from({ length: 48 }, (_, i) => 0.25 + 0.7 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.4)));
  const voice = (d: number, title: string, topic: string, transcript: string): VoiceNote => ({ id: newId(), title, topic, tags: [], transcript, seconds: 74 + d * 9, wave, at: ago(d, 20) });
  await saveAll('voice', [
    voice(1, 'Why models overfit', 'AI/ML', 'A model overfits when it memorises the training data and stops learning the pattern underneath it.'),
    voice(2, 'How M-Pesa float works', 'Fintech', 'Agents trade cash for float, so the money in the system always matches money held in a trust account.'),
    voice(3, 'Salting a password hash', 'Cybersec', 'A salt makes two equal passwords look different, so one stolen list cannot unlock another.'),
  ]);
  await saveAll('connection', ['Product manager', 'Data scientist', 'Founder', 'Security analyst'].map((role) => ({ id: newId(), name: '', role, industry: 'Fintech', note: '', at: +now })));
  await saveAll('meeting', [{ id: newId(), club: 'Rotaract', note: 'Planned the January clean-up', at: ago(5) }, { id: newId(), club: 'Because She Can', note: '', at: ago(12) }]);
  await saveAll('post', [{ id: newId(), topic: 'What a failed deploy taught me', at: ago(9) }]);
  await saveAll('picnic', [{ id: newId(), title: 'End of exams picnic', memory: 'Mandazi, one blanket and far too many jokes.', place: 'Arboretum', at: ago(14) }]);
  await saveAll('reading', [{ id: newId(), title: 'Attention Is All You Need', kind: 'paper', field: 'AI/ML', addedAt: ago(4) }, { id: newId(), title: 'The Innovator\'s Dilemma', kind: 'book', field: 'Fintech', addedAt: ago(3) }]);
  await saveAll('wellness', Array.from({ length: 20 }, (_, i): WellnessDay => ({ id: dayKey(addDays(now, -i)), waterMl: i ? 1000 + ((i * 750) % 1500) : 1250, vitamins: i % 3 ? { Multivitamin: ago(i, 8), 'Vitamin D': ago(i, 8) } : { Multivitamin: ago(i, 8) }, meals: i % 4 ? [ago(i, 8), ago(i, 13)] : [ago(i, 8)], treats: i % 3, steps: 4200 + ((i * 2311) % 6800), calories: 180 + ((i * 61) % 240) })));

  // Google and business tools cannot be reached from the preview, so these stand in for a sync.
  const on = (d: number) => dayKey(addDays(now, d));
  const item = (title: string, type: Item['type'], d: number, more: Partial<Item> = {}): Item => ({ id: newId(), title, type, date: on(d), notes: '', pillars: [], show: { task: ['todo', 'weekly', 'calendar'], block: ['daily', 'weekly', 'calendar'], event: ['daily', 'weekly', 'calendar', 'rundown'], deadline: ['weekly', 'calendar', 'rundown'] }[type] as Item['show'], createdAt: ago(1), updatedAt: ago(1), ...more });
  const done = ago(0, 7);
  await saveAll('item', [
    item('Deep work on the fraud model', 'block', 0, { start: 450, end: 540, pillars: ['career'], notes: 'Feature engineering first, then the notebook', doneAt: done }),
    item('Distributed systems lecture', 'block', 0, { start: 660, end: 780, pillars: ['academics'], notes: 'Room 204' }),
    item('Pitch deck, second draft', 'block', 0, { start: 900, end: 1020, pillars: ['ceo'] }),
    item('Evening walk', 'block', 0, { start: 1080, end: 1125, pillars: ['wellness'] }),
    item('Buy printer toner', 'task', 0, { pillars: ['ceo'], doneAt: done }), item('Call Mum', 'task', 0), item('Return library books', 'task', 0, { pillars: ['academics'] }),
    item('Back up laptop', 'task', -2),
    item('Rotaract planning meeting', 'event', 1, { start: 1050, end: 1110, pillars: ['social'] }), item('Because She Can mentoring', 'event', 3, { start: 600, end: 720, pillars: ['social'] }),
    item('Submit statistics problem set', 'deadline', 2, { pillars: ['academics'] }), item('Print Corner quarterly review', 'deadline', 5, { pillars: ['ceo'] }), item('Picnic at Karura', 'event', 6, { start: 660, end: 900, pillars: ['social', 'wellness'] }),
    item('Dentist', 'event', 9, { start: 570, end: 600, pillars: ['wellness'] }), item('Gym', 'block', 1, { start: 390, end: 450, pillars: ['wellness'] }), item('Draft the Agri-tech post', 'task', 1, { pillars: ['content'] }),
  ]);
  await saveAll('want', [
    { id: newId(), kind: 'need', title: 'Statistics textbook', cost: 1_800, createdAt: ago(3) }, { id: newId(), kind: 'need', title: 'Matatu fare, January', cost: 4_000, createdAt: ago(2) },
    { id: newId(), kind: 'want', title: 'Leather ankle boots', cost: 5_500, createdAt: ago(1), coolUntil: +now + 2 * 86_400_000 }, { id: newId(), kind: 'want', title: 'Noise-cancelling headphones', cost: 12_000, createdAt: ago(8) },
  ]);
  const piece = (title: string, field: string, stage: Content['stage'], d?: number, kind: Content['kind'] = 'linkedin'): Content => ({ id: newId(), title, kind, field, stage, date: d === undefined ? undefined : on(d), notes: '', createdAt: ago(4) });
  await saveAll('content', [piece('What M-Pesa taught me about trust', 'Fintech', 'scheduled', 2), piece('Three soil sensors under KES 5,000', 'Agri-tech', 'drafted'), piece('Why passkeys matter for SACCOs', 'Cybersecurity', 'published', -1, 'commentary'), piece('Small models on cheap phones', 'AI/ML', 'drafted', undefined, 'commentary')]);
  const chance = (title: string, org: string, kind: Opportunity['kind'], stage: Opportunity['stage'], d?: number): Opportunity => ({ id: newId(), title, org, kind, stage, deadline: d === undefined ? undefined : on(d), link: '', notes: '', createdAt: ago(6) });
  await saveAll('opportunity', [chance('Data science intern', 'Sample Bank', 'internship', 'applied', 4), chance('Climate hackathon', 'Sample Hub', 'hackathon', 'saved', 3), chance('Women in Tech scholarship', 'Sample Foundation', 'scholarship', 'interviewing'), chance('Club treasurer', 'Rotaract', 'leadership', 'won')]);
  const g = (title: string, d: number, h: number, long: number): GEvent => ({ id: newId(), title, allDay: false, start: ago(-d, h), end: ago(-d, h + long) });
  await saveAll('gevent', [g('Supervisor catch-up', 0, 14, 1), g('Family dinner', 4, 18, 2), g('Study group', 2, 16, 2)]);
  const crm = (r: Omit<CrmRecord, 'id'>): CrmRecord => ({ id: newId(), currency: 'KES', ...r });
  await saveAll('crm', [
    crm({ provider: 'hubspot', kind: 'lead', title: 'Sample Salon, booking site', amount: 45_000, at: ago(-12) }), crm({ provider: 'hubspot', kind: 'lead', title: 'Sample Hotel, menu cards', amount: 28_000, at: ago(-20) }),
    crm({ provider: 'hubspot', kind: 'followup', title: 'Send Sample Salon the quote', at: ago(2) }), crm({ provider: 'hubspot', kind: 'followup', title: 'Call Sample Hotel back', at: ago(-1) }),
    crm({ provider: 'shopify', kind: 'revenue', title: 'Order #1042', amount: 3_200, at: ago(3) }), crm({ provider: 'shopify', kind: 'revenue', title: 'Order #1041', amount: 1_850, at: ago(5) }), crm({ provider: 'notion', kind: 'doc', title: 'Print Corner pricing', at: ago(1) }),
  ]);
  await saveSettings({ calendar: { on: true, push: true, syncedAt: +now, gone: [] }, tools: { hubspot: { syncedAt: +now }, shopify: { syncedAt: +now }, notion: { syncedAt: +now } } });
}
