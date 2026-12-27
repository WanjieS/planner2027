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
import { Jar } from '../ui/Jar';
import { Choice, Cut, Empty, Field, fitSize, Heading, Meter, Pin, Press, Ribbon, Row, T, Tag, TextButton, Toggle, Wave } from '../ui/kit';
import type { PageProps } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { Sticker, type StickerName } from '../ui/stickers';
import { C } from '../ui/theme';
import { useMoney } from '../ui/useMoney';

const CATEGORY: Record<Category, string> = {
  food: 'Food', transport: 'Transport', bills: 'Bills', rent: 'Rent', school: 'School', health: 'Health', airtime: 'Airtime', shopping: 'Shopping',
  fun: 'Fun', cash: 'Cash', people: 'People', savings: 'Savings', income: 'Income', business: 'Business', other: 'Other',
};
const OUT: Category[] = ['food', 'transport', 'bills', 'rent', 'school', 'health', 'airtime', 'shopping', 'fun', 'cash', 'people', 'business', 'other'];
const ESSENTIAL = new Set<Category>(['food', 'transport', 'bills', 'rent', 'school', 'health', 'airtime', 'business', 'savings', 'income']);

export function Money({ period, now }: PageProps) {
  const txs = useAll('tx');
  const s = useSettings();
  const money = useMoney();
  const [sheet, setSheet] = useState<'paste' | 'goal' | 'jar' | Tx | 'new' | null>(null);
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
      <Row gap={4} style={{ alignItems: 'flex-end' }}>
        <Press onPress={() => setSheet('jar')} label="Add to your savings jar"><Jar share={saved / s.savingsTarget} size={122} /></Press>
        <View style={{ flex: 1, paddingBottom: 12, paddingLeft: 6 }}>
          <T kind="small">Saved for {GOAL_YEAR}</T>
          <T kind="display" adjustsFontSizeToFit numberOfLines={1} style={fitSize(money.fmt(saved), 25, 9)}>{money.fmt(saved)}</T>
          <T kind="small">of {money.fmt(s.savingsTarget)}</T>
          <TextButton title="Change goal" onPress={() => setSheet('goal')} />
        </View>
      </Row>
      <Cut edge="scallop" fill={C.butter} pad={16} seed={2} style={{ marginTop: 6 }}>
        <T kind="hand" center>
          {goal.score === null ? `Your goal starts on 1 January. ${money.fmt(Math.ceil(goal.monthlyNeeded))} a month gets you there.`
            : money.hidden ? `${goal.score}% aligned with your savings goal`
            : `${goal.score}% aligned with your ${`KES ${money.short(s.savingsTarget)}`} goal`}
        </T>
        {goal.score !== null && <T kind="small" center>{saved >= s.savingsTarget ? 'You made it. Every shilling.' : `${money.fmt(Math.ceil(goal.monthlyNeeded))} a month from here finishes it.`}</T>}
      </Cut>
      <Ribbon title="Add to the jar" onPress={() => setSheet('jar')} style={{ marginTop: 12 }} />

      <Heading action="Paste M-Pesa" onAction={() => setSheet('paste')}>Money moves</Heading>
      <Row between style={{ marginBottom: 8 }}>
        <Figure label="In" value={money.fmt(totals.income)} />
        <Figure label="Out" value={money.fmt(totals.spent)} />
      </Row>
      {balance && <T kind="small" style={{ marginBottom: 8 }}>M-Pesa balance {money.fmt(balance.balance!)} at {clock(balance.at)}, {new Date(balance.at).getDate()} {shortMonth(new Date(balance.at).getMonth())}</T>}
      {period.tf !== 'daily' && here.length > 0 && (money.hidden ? <T kind="small">The chart is hidden while your money is private.</T> : (
        <Bars
          series={[{ name: 'In', color: C.moneyIn }, { name: 'Out', color: C.moneyOut }]}
          format={money.fmt}
          rows={bucketsOf(period).map((b) => ({
            label: b.label, long: b.long,
            values: [here.filter((t) => isIncome(t) && t.at >= +b.start && t.at < +b.end).reduce((a, t) => a + t.amount, 0), here.filter((t) => isSpend(t) && t.at >= +b.start && t.at < +b.end).reduce((a, t) => a + t.amount, 0)],
          }))}
        />
      ))}

      <Cut edge="receipt" pad={0} style={{ marginTop: 14, paddingVertical: 20, paddingHorizontal: 14 }}>
        <Pin />
        {here.length === 0 ? (
          <Empty sticker="purse" title="No receipts here yet" body={s.smsImport ? 'New M-Pesa messages land here by themselves.' : 'Paste an M-Pesa message or write one in yourself.'} />
        ) : list.map((t, i) => (
          <View key={t.id}>
            {i > 0 && <View style={{ borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.line }} />}
            <Press onPress={() => setSheet(t)} squish={0.98} label={`${t.party}, ${t.direction === 'in' ? 'received' : 'paid'} ${money.fmt(t.amount)}, ${CATEGORY[t.category]}. Edit`} style={{ flexDirection: 'row', gap: 8, paddingVertical: 10, alignItems: 'center' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <T kind="strong" numberOfLines={1}>{t.party}</T>
                <Row gap={5} wrap>
                  <Tag title={CATEGORY[t.category]} color={t.category === 'savings' ? C.sage : C.blush} />
                  {t.scope === 'business' && <Tag title="Business" color={C.butter} />}
                  <T kind="small" style={{ fontSize: 12 }}>{period.tf === 'daily' ? clock(t.at) : `${new Date(t.at).getDate()} ${shortMonth(new Date(t.at).getMonth())}`}</T>
                </Row>
              </View>
              <T kind="strong" color={t.direction === 'in' ? '#3D6630' : C.ink}>{t.direction === 'in' ? '+' : ''}{money.fmt(t.amount).replace('KES ', '')}</T>
            </Press>
          </View>
        ))}
        {here.length > list.length && <TextButton title={`Show all ${here.length}`} onPress={() => setShowAll(true)} />}
      </Cut>
      <Ribbon small color={C.pastel} title="Write one in" onPress={() => setSheet('new')} style={{ marginTop: 14 }} />

      <Heading action="Set limits" onAction={() => setSheet('goal')}>Treat limits</Heading>
      <T kind="small" style={{ marginBottom: 10 }}>Counts personal spending you marked as a treat, not food, fares or bills.</T>
      {limits.length === 0 ? <T kind="small">No limits set.</T> : limits.map((l) => (
        <View key={l.span} style={{ marginBottom: 14, gap: 5 }}>
          <Row between><T kind="strong">{l.span === 'daily' ? 'Today' : 'This week'}</T><T kind="small">{money.fmt(l.spent)} of {money.fmt(l.limit)}</T></Row>
          <Meter label={`${l.span} treats`} value={l.spent} max={l.limit} color={l.over ? C.rouge : C.sage} />
          {l.over && <Row gap={6}><Sticker name="candy" size={30} /><T kind="hand" style={{ flex: 1 }}>Over by {money.fmt(l.spent - l.limit)}. Tomorrow is a fresh page.</T></Row>}
        </View>
      ))}

      <PasteSheet open={sheet === 'paste'} onClose={() => setSheet(null)} />
      <GoalSheet open={sheet === 'goal'} onClose={() => setSheet(null)} />
      <JarSheet open={sheet === 'jar'} at={stampFor(period, now)} onClose={() => setSheet(null)} />
      <TxSheet key={typeof sheet === 'object' && sheet ? sheet.id : String(sheet)} tx={typeof sheet === 'object' ? sheet : null} open={sheet === 'new' || (typeof sheet === 'object' && sheet !== null)} at={stampFor(period, now)} onClose={() => setSheet(null)} />
    </View>
  );
}

export const Figure = ({ label, value, sticker }: { label: string; value: string; sticker?: StickerName }) => (
  <Row gap={6} style={{ flex: 1 }}>
    {sticker && <Sticker name={sticker} size={36} />}
    <View style={{ flex: 1 }}>
      <T kind="small">{label}</T>
      <T kind="title" adjustsFontSizeToFit numberOfLines={1} style={fitSize(value, 19, 11)}>{value}</T>
    </View>
  </Row>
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
      {result && <Cut fill={C.butter} pad={14}><T kind="strong" accessibilityLiveRegion="polite">{result}</T></Cut>}
      <Ribbon title="Add to ledger" onPress={run} disabled={!text.trim()} />
    </Sheet>
  );
}

function JarSheet({ open, onClose, at }: { open: boolean; onClose: () => void; at: number }) {
  const [amount, setAmount] = useState('');
  const n = parseAmount(amount);
  const move = async (direction: 'in' | 'out') => {
    if (!n) return;
    const s = settings();
    const before = savedSoFar(all('tx'), s);
    await save('tx', { id: newId(), direction, amount: n, fee: 0, party: direction === 'out' ? 'Savings jar' : 'Taken from savings', category: 'savings', scope: 'personal', essential: true, at, source: 'manual' });
    setAmount('');
    onClose();
    if (direction === 'out') {
      const after = before + n;
      celebrate(after >= s.savingsTarget && before < s.savingsTarget ? 'bow' : 'purse', after >= s.savingsTarget && before < s.savingsTarget ? 'The jar is full. You did it!' : 'Into the jar!');
    }
  };
  return (
    <Sheet open={open} title="Savings jar" onClose={onClose}>
      <Field label="Amount in KES" value={amount} onChangeText={setAmount} keyboardType="numbers-and-punctuation" placeholder="2,000 or 2k" autoFocus />
      <T kind="small">M-Shwari, Ziidi and KCB M-Pesa transfers join the jar by themselves when you import them, so only add other savings here.</T>
      <Ribbon title="Put it in" onPress={() => void move('out')} disabled={!n} />
      <TextButton title="Take this much out" onPress={() => void move('in')} disabled={!n} />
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
      <Wave />
      <Field label="Daily treat limit" hint="Leave empty for no limit." value={v.day} onChangeText={set('day')} keyboardType="numbers-and-punctuation" />
      <Field label="Weekly treat limit" value={v.week} onChangeText={set('week')} keyboardType="numbers-and-punctuation" />
      <Ribbon title="Save" disabled={!ok} onPress={() => { if (ok) void saveSettings({ savingsTarget: target, openingSavings: opening, dailyLimit: day, weeklyLimit: week }).then(onClose); }} />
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
  const [sure, setSure] = useState(false);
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
      <Ribbon title="Save" onPress={() => void submit()} disabled={!n} />
      {tx && (sure ? <Row between><T kind="strong">Delete it for good?</T><Row><TextButton title="Keep" onPress={() => setSure(false)} /><TextButton title="Delete" onPress={() => void remove('tx', tx.id).then(onClose)} /></Row></Row> : <TextButton title="Delete entry" onPress={() => setSure(true)} />)}
    </Sheet>
  );
}

/** One line for the cover page. */
export function useMoneyGlance(p: PageProps) {
  const txs = useAll('tx');
  const money = useMoney();
  const t = ledgerTotals(txs, periodOf(p.period.tf, p.period.start));
  return { big: money.short(t.spent), small: t.count ? `spent, ${money.short(t.income)} in` : 'nothing spent' };
}
