import { useState } from 'react';
import { View } from 'react-native';
import { remove, save, useAll } from '../data/store';
import { type Idea, SCORE_AXES, type ScoreAxis, type VentureEntry } from '../data/types';
import { parseAmount, ventureTotals } from '../lib/finance';
import { newId } from '../lib/id';
import { addDays, bucketsOf, inPeriod, type Period, shortMonth, stampFor, startOfDay, TIMEFRAME_LABEL } from '../lib/time';
import { cue } from '../platform/feedback';
import { useRecorder } from '../platform/recorder';
import { Bars } from '../ui/Bars';
import { celebrate } from '../ui/Celebrate';
import { Planned } from '../ui/Entries';
import { Button, Card, Choice, DeleteButton, Empty, Field, fitSize, Heading, Hero, Press, Row, Rule, T, Tag, TextButton } from '../ui/kit';
import { Split } from '../ui/layout';
import type { PageProps } from '../ui/nav';
import { Business } from './Business';
import { Sheet } from '../ui/Sheet';
import { Icon } from '../ui/Icon';
import { C } from '../ui/theme';
import { useMoney } from '../ui/useMoney';

const AXIS: Record<ScoreAxis, string> = { demand: 'People want it', edge: 'I have an edge', effort: 'Easy to start', love: 'I would love it' };
export const viability = (i: Idea) => Math.round((SCORE_AXES.reduce((a, k) => a + i.scores[k], 0) / (SCORE_AXES.length * 5)) * 100);
const verdict = (v: number) => (v >= 75 ? 'Ready to test' : v >= 50 ? 'Worth a closer look' : v > 0 ? 'Not convincing yet' : 'Not scored yet');

export function Ceo({ period, now }: PageProps) {
  const ideas = useAll('idea').sort((a, b) => b.createdAt - a.createdAt);
  const live = ideas.filter((i) => i.launchedAt);
  const seeds = ideas.filter((i) => !i.launchedAt);
  const [openId, setOpen] = useState<string | null>(null);
  const open = ideas.find((i) => i.id === openId);
  const [draft, setDraft] = useState(false);
  const money = useMoney();
  const entries = useAll('entry');
  const txs = useAll('tx');
  const net = live.reduce((a, v) => a + ventureTotals(v.id, entries, txs, period).net, 0);
  return (
    <View>
      {live.length > 0
        ? <Hero label={`Net profit, ${live.length === 1 ? '1 venture' : `${live.length} ventures`}`} value={money.fmt(net)} note={`${seeds.length} ${seeds.length === 1 ? 'idea' : 'ideas'} waiting`}><Button icon="plus" title="New idea" onPress={() => setDraft(true)} /></Hero>
        : <Hero label="Ideas" value={String(seeds.length)} note="Score them, then launch the strongest."><Button icon="plus" title="New idea" onPress={() => setDraft(true)} /></Hero>}
      <Split a={<>
      <Planned pillar="ceo" period={period} now={now} />
      {live.length > 0 && <Heading>Ventures</Heading>}
      <View style={{ gap: 14 }}>{live.map((v) => <Venture key={v.id} idea={v} period={period} now={now} onOpen={() => setOpen(v.id)} />)}</View>
      <Business now={now} />
      </>} b={<>
      <Heading>Ideas</Heading>
      {seeds.length === 0 ? <Empty title="No ideas yet" body="Write one down or dictate it. You can score it later." /> : (
        <View style={{ gap: 10 }}>
          {seeds.map((i) => (
            <Press key={i.id} onPress={() => setOpen(i.id)} give={0.99} label={`${i.title}. ${verdict(viability(i))}. Open`} style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 16, flexDirection: 'row', gap: 16 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <T kind="strong" numberOfLines={2}>{i.title}</T>
                <T kind="small" numberOfLines={2}>{i.pitch}</T>
                {i.capitalNeeded > 0 && <T kind="small" color={C.soft}>Needs KES {money.short(i.capitalNeeded)}</T>}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <T kind="display">{viability(i) ? `${viability(i)}%` : '–'}</T>
                <T kind="small">{viability(i) ? 'viable' : 'not scored'}</T>
              </View>
            </Press>
          ))}
        </View>
      )}
      </>} />
      <Sheet open={draft} title="New idea" onClose={() => setDraft(false)}><IdeaForm onDone={(id) => (setDraft(false), setOpen(id))} /></Sheet>
      <Sheet open={!!open} title={open?.title ?? ''} onClose={() => setOpen(null)}>{open && <IdeaBoard key={open.id} idea={open} onClose={() => setOpen(null)} />}</Sheet>
    </View>
  );
}

function IdeaForm({ idea, onDone }: { idea?: Idea; onDone: (id: string) => void }) {
  const [title, setTitle] = useState(idea?.title ?? '');
  const [pitch, setPitch] = useState(idea?.pitch ?? '');
  const [tags, setTags] = useState(idea?.tags.join(', ') ?? '');
  const [capital, setCapital] = useState(idea?.capitalNeeded ? String(idea.capitalNeeded) : '');
  const mic = useRecorder((r) => setPitch((p) => `${p} ${r.transcript}`.trim()), 'dictate');
  const cap = capital.trim() ? parseAmount(capital) : 0;
  const submit = async () => {
    if (cap === null) return;
    const base: Idea = idea ?? { id: newId(), title: '', pitch: '', tags: [], capitalNeeded: 0, scores: { demand: 0, edge: 0, effort: 0, love: 0 }, notes: [], createdAt: Date.now() };
    const words = (mic.transcript ? `${pitch} ${mic.transcript}` : pitch).trim();
    await save('idea', { ...base, title: title.trim() || words.split(/\s+/).slice(0, 5).join(' '), pitch: words, tags: tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 6), capitalNeeded: cap });
    cue('done');
    onDone(base.id);
  };
  return (
    <>
      <Field label="The idea" multiline value={mic.status === 'recording' ? `${pitch} ${mic.transcript}`.trim() : pitch} editable={mic.status === 'idle'} onChangeText={setPitch} placeholder="What is it, and who needs it?" />
      <Button small icon={mic.status === 'recording' ? 'square' : 'mic'} tone={mic.status === 'recording' ? 'main' : 'light'} title={mic.status === 'recording' ? 'Stop and keep the words' : 'Dictate it'} onPress={() => void (mic.status === 'recording' ? mic.stop() : mic.start())} disabled={mic.status === 'saving'} />
      {mic.problem && <T kind="small">{mic.problem}</T>}
      <Field label="Name" value={title} onChangeText={setTitle} maxLength={60} placeholder="Taken from the idea if left empty" />
      <Field label="Tags, separated by commas" value={tags} onChangeText={setTags} placeholder="food, campus" autoCapitalize="none" />
      <Field label="Money needed to start, in KES" value={capital} onChangeText={setCapital} keyboardType="numbers-and-punctuation" placeholder="20k" />
      <Button title={idea ? 'Save changes' : 'Save idea'} onPress={() => void submit()} disabled={mic.status !== 'idle' || cap === null || !(title.trim() || pitch.trim())} />
    </>
  );
}

function IdeaBoard({ idea, onClose }: { idea: Idea; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [edit, setEdit] = useState(false);
  const entries = useAll('entry').filter((e) => e.ideaId === idea.id);
  const money = useMoney();
  const v = viability(idea);
  if (edit) return <IdeaForm idea={idea} onDone={() => setEdit(false)} />;
  const launch = async () => {
    await save('idea', { ...idea, launchedAt: Date.now() });
    onClose();
    celebrate(`${idea.title} is launched`);
  };
  const erase = async () => {
    for (const e of entries) await remove('entry', e.id);
    await remove('idea', idea.id);
    onClose();
  };
  return (
    <>
      {idea.pitch ? <T>{idea.pitch}</T> : null}
      <Row wrap gap={6}>{idea.tags.map((t) => <Tag key={t} title={t} />)}{idea.capitalNeeded > 0 && <Tag title={`needs ${money.fmt(idea.capitalNeeded)}`} dot={C.camel} />}</Row>
      <TextButton title="Edit details" onPress={() => setEdit(true)} />
      <Rule />
      <Row between><T kind="title">Scorecard</T><T kind="small">{v ? `${v}%. ` : ''}{verdict(v)}</T></Row>
      {SCORE_AXES.map((k) => (
        <Row key={k} between>
          <T kind="strong" style={{ flex: 1 }}>{AXIS[k]}</T>
          <Row gap={4}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Press key={n} label={`${AXIS[k]}: ${n} of 5`} accessibilityState={{ selected: idea.scores[k] === n }} hitSlop={{ left: 2, right: 2, top: 4, bottom: 4 }} onPress={() => void save('idea', { ...idea, scores: { ...idea.scores, [k]: n } })} style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: n <= idea.scores[k] ? C.obsidian : C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: n <= idea.scores[k] ? C.obsidian : C.card }}>
                <T kind="small" color={n <= idea.scores[k] ? C.ivory : C.ink}>{n}</T>
              </Press>
            ))}
          </Row>
        </Row>
      ))}
      <Rule />
      <T kind="title">Notes</T>
      {idea.notes.map((n) => (
        <Row key={n.id} between gap={12}><T style={{ flex: 1 }}>{n.text}</T><TextButton title="Remove" onPress={() => void save('idea', { ...idea, notes: idea.notes.filter((x) => x.id !== n.id) })} /></Row>
      ))}
      <Field label="Add a note" value={note} onChangeText={setNote} maxLength={140} returnKeyType="done" onSubmitEditing={() => {
        if (!note.trim()) return;
        void save('idea', { ...idea, notes: [...idea.notes, { id: newId(), text: note.trim(), tone: (idea.notes.length % 3) as 0 | 1 | 2 }] });
        setNote('');
      }} />
      {!idea.launchedAt && <Button icon="rocket" title="Launch as a venture" onPress={() => void launch()} />}
      <DeleteButton ask={`Delete this${entries.length ? ` and its ${entries.length} money entries` : ''}?`} onDelete={() => void erase()} />
    </>
  );
}

const ENTRY: Record<VentureEntry['type'], string> = { revenue: 'Sale', direct: 'Stock and materials', overhead: 'Running cost', capital: 'Capital put in' };

function Venture({ idea, period, now, onOpen }: { idea: Idea; period: Period; now: Date; onOpen: () => void }) {
  const entries = useAll('entry');
  const txs = useAll('tx');
  const money = useMoney();
  const [span, setSpan] = useState<'period' | 'ninety' | 'all'>('period');
  const [adding, setAdding] = useState(false);
  const today = startOfDay(now);
  const range: Period | undefined = span === 'period' ? period : span === 'ninety' ? { tf: 'daily', key: '90', start: addDays(today, -89), end: addDays(today, 1) } : undefined;
  const t = ventureTotals(idea.id, entries, txs, range);
  const ever = ventureTotals(idea.id, entries, txs);
  const bars = (() => {
    if (span === 'period') return period.tf === 'daily' ? null : bucketsOf(period);
    // Six even slices for the longer views, from launch or from 90 days ago.
    const first = span === 'ninety' ? range!.start : startOfDay(Math.min(idea.launchedAt!, ...entries.filter((e) => e.ideaId === idea.id).map((e) => e.at)));
    const size = Math.max(1, Math.ceil((+addDays(today, 1) - +first) / 86_400_000 / 6));
    return Array.from({ length: 6 }, (_, i) => {
      const start = addDays(first, i * size);
      const label = `${start.getDate()} ${shortMonth(start.getMonth())}`;
      return { label, long: `${size} days from ${label}`, start, end: addDays(start, size) };
    });
  })();
  const mine = entries.filter((e) => e.ideaId === idea.id && (!range || inPeriod(range, e.at))).sort((a, b) => b.at - a.at).slice(0, 5);
  return (
    <Card fill={C.card}>
      <Press onPress={onOpen} label={`Open ${idea.title}`} give={0.99} style={{ minHeight: 44, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}><T kind="title" style={{ flex: 1 }}>{idea.title}</T><Icon name="chevron-right" color={C.soft} /></Press>
      <Choice options={['period', 'ninety', 'all'] as const} labels={{ period: TIMEFRAME_LABEL[period.tf], ninety: '90 days', all: 'All time' }} value={span} onChange={setSpan} />
      <View style={{ marginTop: 16, marginBottom: 12 }}>
        <T kind="small">Net profit</T>
        <T kind="display" color={t.net < 0 ? C.oxblood : C.ink} adjustsFontSizeToFit numberOfLines={1} style={fitSize(money.fmt(t.net), 32, 11)}>{money.fmt(t.net)}</T>
      </View>
      {([['Revenue', t.revenue], ['Stock and materials', -t.direct], ['Gross profit', t.gross], ['Running costs', -t.overhead]] as const).map(([k, n]) => (
        <Row key={k} between style={{ paddingVertical: 9, borderTopWidth: 1, borderColor: C.line }}><T kind={k === 'Gross profit' ? 'strong' : 'body'}>{k}</T><T kind="strong">{money.fmt(n)}</T></Row>
      ))}
      <Row between style={{ paddingVertical: 9, borderTopWidth: 1, borderColor: C.line }}><T>Capital put in, all time</T><T kind="strong">{money.fmt(ever.capital)}</T></Row>
      {bars && !money.hidden && (t.revenue > 0 || t.spent > 0) && (
        <View style={{ marginTop: 10 }}>
          <Bars series={[{ name: 'Sales', color: C.oxblood }, { name: 'Costs', color: C.camel }]} format={money.fmt} rows={bars.map((b) => {
            const x = ventureTotals(idea.id, entries, txs, { tf: 'daily', key: '', start: b.start, end: b.end });
            return { label: b.label, long: b.long, values: [x.revenue, x.spent] };
          })} />
        </View>
      )}
      {mine.map((e) => (
        <Row key={e.id} between><T kind="small" style={{ flex: 1 }}>{e.note || ENTRY[e.type]}, {money.fmt(e.amount)}</T><TextButton title="Undo" onPress={() => void remove('entry', e.id)} /></Row>
      ))}
      <Button small tone="light" icon="plus" title="Log money" onPress={() => setAdding(true)} style={{ marginTop: 10 }} />
      <Sheet open={adding} title={idea.title} onClose={() => setAdding(false)}><EntryForm ideaId={idea.id} at={stampFor(period, now)} onDone={() => setAdding(false)} /></Sheet>
    </Card>
  );
}

function EntryForm({ ideaId, at, onDone }: { ideaId: string; at: number; onDone: () => void }) {
  const [type, setType] = useState<VentureEntry['type']>('revenue');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const n = parseAmount(amount);
  return (
    <>
      <Choice options={['revenue', 'direct', 'overhead', 'capital'] as const} labels={ENTRY} value={type} onChange={setType} />
      <Field label="Amount in KES" value={amount} onChangeText={setAmount} keyboardType="numbers-and-punctuation" />
      <Field label="Note" value={note} onChangeText={setNote} maxLength={80} />
      <T kind="small">M-Pesa entries marked Business can be counted here too, from the Money page.</T>
      <Button title="Save" disabled={!n} onPress={() => { if (n) void save('entry', { id: newId(), ideaId, type, amount: n, at, note: note.trim() }).then(() => (cue('done'), onDone())); }} />
    </>
  );
}

export function useCeoGlance() {
  const ideas = useAll('idea');
  const live = ideas.filter((i) => i.launchedAt).length;
  return { big: String(ideas.length), small: `${ideas.length === 1 ? 'idea' : 'ideas'}${live ? `, ${live} launched` : ''}` };
}
