import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { importPaste, warnIfOver } from '../data/actions';
import { all, remove, save, saveSettings, settings, useAll, useSettings } from '../data/store';
import type { Category, Scope, Tx } from '../data/types';
import { goalAlignment, GOAL_YEAR, isIncome, isSpend, ledgerTotals, limitStates, parseAmount, savedSoFar } from '../lib/finance';
import { newId } from '../lib/id';
import { ruleId } from '../lib/mpesa';
import { bucketsOf, clock, inPeriod, periodOf, shortMonth, stampFor } from '../lib/time';
import { cue } from '../platform/feedback';
import { Bars } from '../ui/Bars';
import { celebrate } from '../ui/Celebrate';
import { Planned } from '../ui/Entries';
import type { IconName } from '../ui/Icon';
import { Button, Card, Choice, DeleteButton, Empty, Field, fitSize, Heading, Hero, Item, Meter, Row, Rule, T, TextButton, Toggle } from '../ui/kit';
import { Split } from '../ui/layout';
import type { PageProps } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { C } from '../ui/theme';
import { useMoney } from '../ui/useMoney';
import { NeedsAndWants } from './Needs';

const CATEGORY: Record<Category, string> = {
  food: 'Food', transport: 'Transport', bills: 'Bills', rent: 'Rent', school: 'School', health: 'Health', airtime: 'Airtime', shopping: 'Shopping',
  fun: 'Fun', cash: 'Cash', people: 'People', savings: 'Savings', income: 'Income', business: 'Business', other: 'Other',
};
const OUT: Category[] = ['food', 'transport', 'bills', 'rent', 'school', 'health', 'airtime', 'shopping', 'fun', 'cash', 'people', 'business', 'other'];
const ESSENTIAL = new Set<Category>(['food', 'transport', 'bills', 'rent', 'school', 'health', 'airtime', 'business', 'savings', 'income']);

const ICON: Record<Category, IconName> = {
  food: 'utensils', transport: 'bus', bills: 'receipt', rent: 'house', school: 'graduation-cap', health: 'heart-pulse', airtime: 'smartphone', shopping: 'shopping-bag',
  fun: 'ticket', cash: 'banknote', people: 'user', savings: 'piggy-bank', income: 'arrow-down-left', business: 'store', other: 'ellipsis',
};

export function Money({ period, now }: PageProps) {
  const txs = useAll('tx');
  const s = useSettings();
  const money = useMoney();
  const [sheet, setSheet] = useState<'paste' | 'goal' | 'savings' | Tx | 'new' | null>(null);
  const [showAll, setShowAll] = useState(false);

  const here = useMemo(() => txs.filter((t) => inPeriod(period, t.at)).sort((a, b) => b.at - a.at), [txs, period]);
  const totals = useMemo(() => ledgerTotals(txs, period), [txs, period]);
  const saved = savedSoFar(txs, s);
  const goal = goalAlignment(saved, s.savingsTarget, now);
  const balance = useMemo(() => txs.filter((t) => t.balance !== undefined).sort((a, b) => b.at - a.at)[0], [txs]);
  const limits = limitStates(txs, s, now).filter((l) => l.limit > 0);
  const list = showAll ? here : here.slice(0, 12);

  return (
    <View>
      <Hero label={`Saved for ${GOAL_YEAR}`} value={money.fmt(saved)} note={`of ${money.fmt(s.savingsTarget)}`}>
        <Meter label="Savings goal" value={saved} max={s.savingsTarget} />
        <T kind="small" color={C.soft}>
          {saved >= s.savingsTarget ? 'You reached your goal.'
            : goal.score === null ? `${money.fmt(Math.ceil(goal.monthlyNeeded))} a month from 1 January gets there.`
            : `${goal.score}% aligned with your goal. ${money.fmt(Math.ceil(goal.monthlyNeeded))} a month from here reaches it.`}
        </T>
        <Row><Button icon="plus" title="Add savings" onPress={() => setSheet('savings')} style={{ flex: 1 }} /><Button tone="light" title="Edit goal" onPress={() => setSheet('goal')} /></Row>
      </Hero>

      <Split a={<>
      <Planned pillar="money" period={period} now={now} />
      <Heading action="Paste M-Pesa" onAction={() => setSheet('paste')}>Transactions</Heading>
      <Row between style={{ marginBottom: 8 }}>
        <Figure label="In" value={money.fmt(totals.income)} />
        <Figure label="Out" value={money.fmt(totals.spent)} />
      </Row>
      {balance && <T kind="small" style={{ marginBottom: 8 }}>M-Pesa balance {money.fmt(balance.balance!)} at {clock(balance.at)}, {new Date(balance.at).getDate()} {shortMonth(new Date(balance.at).getMonth())}</T>}
      {period.tf !== 'daily' && here.length > 0 && (money.hidden ? <T kind="small">The chart is hidden while privacy masking is on.</T> : (
        <Bars
          series={[{ name: 'In', color: C.camel }, { name: 'Out', color: C.oxblood }]}
          format={money.fmt}
          rows={bucketsOf(period).map((b) => ({
            label: b.label, long: b.long,
            values: [here.filter((t) => isIncome(t) && t.at >= +b.start && t.at < +b.end).reduce((a, t) => a + t.amount, 0), here.filter((t) => isSpend(t) && t.at >= +b.start && t.at < +b.end).reduce((a, t) => a + t.amount, 0)],
          }))}
        />
      ))}
      <View style={{ height: 8 }} />

      {here.length === 0 ? (
        <Empty title="No transactions here yet" body={s.smsImport ? 'New M-Pesa messages appear here by themselves.' : 'Paste an M-Pesa message, or add one yourself.'} />
      ) : list.map((t, i) => (
        <Item
          key={t.id} first={i === 0} icon={ICON[t.category]} title={t.party}
          note={[CATEGORY[t.category], t.scope === 'business' && t.category !== 'business' ? 'Business' : '', period.tf === 'daily' ? clock(t.at) : `${new Date(t.at).getDate()} ${shortMonth(new Date(t.at).getMonth())}`].filter(Boolean).join(' · ')}
          onPress={() => setSheet(t)} label={`${t.party}, ${t.direction === 'in' ? 'received' : 'paid'} ${money.fmt(t.amount)}, ${CATEGORY[t.category]}. Edit`}
          right={<T kind="strong">{t.direction === 'in' ? '+' : '−'}{money.fmt(t.amount).replace('KES ', '')}</T>}
        />
      ))}
      {here.length > list.length && <TextButton title={`Show all ${here.length}`} onPress={() => setShowAll(true)} />}
      <Button small tone="light" icon="plus" title="Add transaction" onPress={() => setSheet('new')} style={{ marginTop: 12 }} />
      </>} b={<>
      <NeedsAndWants now={now} />

      <Heading action="Set limits" onAction={() => setSheet('goal')}>Spending limits</Heading>
      <T kind="small" style={{ marginBottom: 10 }}>Counts personal spending marked as a treat, not food, fares or bills.</T>
      {limits.length === 0 ? <T kind="small">No limits set.</T> : limits.map((l) => (
        <View key={l.span} style={{ marginBottom: 18, gap: 8 }}>
          <Row between><T kind="strong">{l.span === 'daily' ? 'Today' : 'This week'}</T><T kind="small">{money.fmt(l.spent)} of {money.fmt(l.limit)}</T></Row>
          <Meter label={`${l.span} treats`} value={l.spent} max={l.limit} color={l.over ? C.oxblood : C.camel} />
          {l.over && <T kind="small" color={C.oxblood}>Over by {money.fmt(l.spent - l.limit)}</T>}
        </View>
      ))}
      </>} />

      <PasteSheet open={sheet === 'paste'} onClose={() => setSheet(null)} />
      <GoalSheet open={sheet === 'goal'} onClose={() => setSheet(null)} />
      <SavingsSheet open={sheet === 'savings'} at={stampFor(period, now)} onClose={() => setSheet(null)} />
      <TxSheet key={typeof sheet === 'object' && sheet ? sheet.id : String(sheet)} tx={typeof sheet === 'object' ? sheet : null} open={sheet === 'new' || (typeof sheet === 'object' && sheet !== null)} at={stampFor(period, now)} onClose={() => setSheet(null)} />
    </View>
  );
}

const Figure = ({ label, value }: { label: string; value: string }) => (
  <Card style={{ flex: 1 }}>
    <T kind="small">{label}</T>
    <T kind="title" adjustsFontSizeToFit numberOfLines={1} style={fitSize(value, 20, 11)}>{value}</T>
  </Card>
);

export function PasteSheet({ open, onClose, initial = '' }: { open: boolean; onClose: () => void; initial?: string }) {
  const [text, setText] = useState(initial);
  const [result, setResult] = useState<string | null>(null);
  const close = () => (setText(''), setResult(null), onClose());
  const run = async () => {
    const r = await importPaste(text);
    const parts = [
      r.added.length ? `Added ${r.added.length} ${r.added.length === 1 ? 'entry' : 'entries'}.` : 'Nothing new was added.',
      r.repeats ? `${r.repeats} ${r.repeats === 1 ? 'was' : 'were'} already in your ledger.` : '',
      r.unread ? `${r.unread} ${r.unread === 1 ? 'piece was' : 'pieces were'} not a confirmed M-Pesa message.` : '',
    ];
    setResult(parts.filter(Boolean).join(' '));
    if (r.added.length) (setText(''), cue('done'));
  };
  return (
    <Sheet open={open} title="Paste M-Pesa messages" onClose={close}>
      <T>Copy one message or many from your inbox. They are read on this phone and never sent anywhere.</T>
      <Field label="Messages" multiline value={text} onChangeText={(t) => (setText(t), setResult(null))} placeholder="TAB1CD2EF3 Confirmed. Ksh500.00 sent to..." autoCorrect={false} style={{ minHeight: 150, fontSize: 15 }} />
      {result && <Card><T kind="strong" accessibilityLiveRegion="polite">{result}</T></Card>}
      <Button title="Add to ledger" onPress={run} disabled={!text.trim()} />
    </Sheet>
  );
}

function SavingsSheet({ open, onClose, at }: { open: boolean; onClose: () => void; at: number }) {
  const [amount, setAmount] = useState('');
  const n = parseAmount(amount);
  const move = async (direction: 'in' | 'out') => {
    if (!n) return;
    const s = settings();
    const before = savedSoFar(all('tx'), s);
    await save('tx', { id: newId(), direction, amount: n, fee: 0, party: direction === 'out' ? 'Savings' : 'Taken from savings', category: 'savings', scope: 'personal', essential: true, at, source: 'manual' });
    setAmount('');
    onClose();
    if (direction === 'out') {
      const after = before + n;
      celebrate(after >= s.savingsTarget && before < s.savingsTarget ? 'You reached your savings goal' : 'Added to your savings');
    }
  };
  return (
    <Sheet open={open} title="Add savings" onClose={onClose}>
      <Field label="Amount in KES" value={amount} onChangeText={setAmount} keyboardType="numbers-and-punctuation" placeholder="2,000 or 2k" autoFocus />
      <T kind="small">M-Shwari, Ziidi and KCB M-Pesa transfers are counted when you import them, so only add other savings here.</T>
      <Button title="Add" onPress={() => void move('out')} disabled={!n} />
      <TextButton title="Take this amount out" onPress={() => void move('in')} disabled={!n} />
    </Sheet>
  );
}

function GoalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Sheet open={open} title="Goal and limits" onClose={onClose}><GoalForm onClose={onClose} /></Sheet>;
}

function GoalForm({ onClose }: { onClose: () => void }) {
  const s = useSettings();
  const [v, setV] = useState({ target: String(s.savingsTarget), opening: String(s.openingSavings), day: String(s.dailyLimit), week: String(s.weeklyLimit) });
  const set = (k: keyof typeof v) => (t: string) => setV((x) => ({ ...x, [k]: t }));
  const target = parseAmount(v.target);
  const zeroOk = (t: string) => (t.trim() === '' || /^0+$/.test(t.trim()) ? 0 : parseAmount(t));
  const [opening, day, week] = [zeroOk(v.opening), zeroOk(v.day), zeroOk(v.week)];
  const ok = target !== null && opening !== null && day !== null && week !== null;
  return (
    <>
      <Field label={`Savings target for ${GOAL_YEAR}, in KES`} value={v.target} onChangeText={set('target')} keyboardType="numbers-and-punctuation" />
      <Field label="Already saved before you started" value={v.opening} onChangeText={set('opening')} keyboardType="numbers-and-punctuation" />
      <Rule />
      <Field label="Daily treat limit" hint="Leave empty for no limit." value={v.day} onChangeText={set('day')} keyboardType="numbers-and-punctuation" />
      <Field label="Weekly treat limit" value={v.week} onChangeText={set('week')} keyboardType="numbers-and-punctuation" />
      <Button title="Save" disabled={!ok} onPress={() => { if (ok) void saveSettings({ savingsTarget: target, openingSavings: opening, dailyLimit: day, weeklyLimit: week }).then(onClose); }} />
    </>
  );
}

function TxSheet({ tx, open, onClose, at }: { tx: Tx | null; open: boolean; onClose: () => void; at: number }) {
  const ventures = useAll('idea').filter((i) => i.launchedAt);
  const [direction, setDirection] = useState<'in' | 'out'>(tx?.direction ?? 'out');
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '');
  const [party, setParty] = useState(tx?.party ?? '');
  const [category, setCategory] = useState<Category>(tx?.category ?? 'food');
  const [scope, setScope] = useState<Scope>(tx?.scope ?? 'personal');
  const [essential, setEssential] = useState(tx?.essential ?? true);
  const [ventureId, setVenture] = useState(tx?.ventureId);
  const [remember, setRemember] = useState(!!tx && tx.source !== 'manual');
  const n = parseAmount(amount);
  const cat: Category = category === 'savings' ? 'savings' : direction === 'in' ? (category === 'other' ? 'other' : 'income') : category === 'income' ? 'other' : category;

  const submit = async () => {
    if (!n) return;
    const before = limitStates(all('tx'), settings(), new Date());
    const name = party.trim() || (direction === 'in' ? 'Money in' : CATEGORY[cat]);
    await save('tx', { ...(tx ?? { id: newId(), fee: 0, at, source: 'manual' as const }), direction, amount: n, party: name, category: cat, scope, essential, ventureId: scope === 'business' ? ventureId : undefined });
    if (remember && tx) await save('rule', { id: ruleId(name, direction), category: cat, scope, essential });
    await warnIfOver(before);
    cue('done');
    onClose();
  };
  return (
    <Sheet open={open} title={tx ? 'Edit entry' : 'New entry'} onClose={onClose}>
      <Choice options={['out', 'in'] as const} labels={{ out: 'Money out', in: 'Money in' }} value={direction} onChange={setDirection} />
      <Field label="Amount in KES" value={amount} onChangeText={setAmount} keyboardType="numbers-and-punctuation" placeholder="350" />
      <Field label={direction === 'out' ? 'Paid to' : 'Received from'} value={party} onChangeText={setParty} maxLength={60} />
      {direction === 'out' && cat !== 'savings' && (
        <Choice options={OUT} labels={CATEGORY} value={cat} onChange={(c) => (setCategory(c), setEssential(ESSENTIAL.has(c)), c === 'business' && setScope('business'))} />
      )}
      <Choice options={['personal', 'business'] as const} labels={{ personal: 'Personal', business: 'Business' }} value={scope} onChange={setScope} />
      {scope === 'business' && ventures.length > 0 && (
        <View style={{ gap: 6 }}>
          <T kind="small">Count it towards</T>
          <Choice options={['none', ...ventures.map((x) => x.id)]} labels={{ none: 'No venture', ...Object.fromEntries(ventures.map((x) => [x.id, x.title])) }} value={ventureId ?? 'none'} onChange={(id) => setVenture(id === 'none' ? undefined : id)} />
        </View>
      )}
      {direction === 'out' && scope === 'personal' && cat !== 'savings' && <Toggle title="This was a treat" note="Treats count towards your limits." value={!essential} onChange={(t) => setEssential(!t)} />}
      {tx && tx.source !== 'manual' && <Toggle title={`Always file ${party || 'this'} this way`} value={remember} onChange={setRemember} />}
      <Button title="Save" onPress={() => void submit()} disabled={!n} />
      {tx && <DeleteButton title="Delete entry" onDelete={() => void remove('tx', tx.id).then(onClose)} />}
    </Sheet>
  );
}

/** One line for the cover page. */
export function useMoneyGlance(p: PageProps) {
  const txs = useAll('tx');
  const money = useMoney();
  const t = ledgerTotals(txs, periodOf(p.period.tf, p.period.start));
  return { big: money.fmt(t.spent), small: t.count ? `spent, ${money.fmt(t.income)} received` : 'spent' };
}
