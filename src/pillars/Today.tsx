import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { bringForward } from '../data/actions';
import { deleteItem, saveItem } from '../data/planner';
import { remove, saveAll, useAll, useSettings } from '../data/store';
import { shownTitle, useAgenda } from '../data/useAgenda';
import type { Surface } from '../data/types';
import { type Entry, overdueItems, progressOf, timeOf, timeRange } from '../lib/agenda';
import { leftBehind, rollForward } from '../lib/tasks';
import { dayKey, daysIn, fromDayKey, monthName, periodOf, shortMonth, weekdayName } from '../lib/time';
import { cue } from '../platform/feedback';
import { DatePick } from '../ui/DatePick';
import { dotOf, EntryRow, openEntryOf, tick } from '../ui/Entries';
import { openEntry } from '../ui/entryStore';
import { Card, Heading, IconButton, Meter, Press, Row, Struck, T, Tag, TextButton, Tick } from '../ui/kit';
import { Split, useLayout } from '../ui/layout';
import { folder, jumpTo, type PageProps, stepPeriod, toToday, zoomTo } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { C, F, GUTTER } from '../ui/theme';
import { useMoney } from '../ui/useMoney';
import { MonthGrid } from '../ui/MonthGrid';

export function Today(p: PageProps) {
  if (p.period.tf === 'daily') return <Day {...p} />;
  if (p.period.tf === 'yearly') return <Year {...p} />;
  if (p.period.tf === 'monthly') return <View style={{ marginTop: 16 }}><MonthGrid month={p.period.start} now={p.now} /></View>;
  return <Board {...p} />;
}

function Progress({ entries, empty }: { entries: Entry[]; empty: string }) {
  const p = progressOf(entries);
  return (
    <View style={{ marginTop: 14, gap: 9 }}>
      <Row between><T kind="title">{p.total ? `${p.done} of ${p.total} done` : empty}</T>{p.total > 0 && <T kind="title" color={C.soft}>{p.pct}%</T>}</Row>
      <Meter label="Done" value={p.done} max={p.total} />
    </View>
  );
}

/* ---------- one day ---------- */

function Day({ period, now }: PageProps) {
  const entries = useAgenda(period.start, period.end, now);
  const isToday = period.key === dayKey(now);
  const plan = entries.filter((e) => e.on.includes('daily') || (e.start !== undefined && e.type === 'block'));
  const todo = entries.filter((e) => e.on.includes('todo')).sort((a, b) => Number(a.done) - Number(b.done));
  const rest = entries.filter((e) => e.tick && !plan.includes(e) && !todo.includes(e));
  return (
    <View>
      <Progress entries={entries} empty="A clear page" />
      <Split a={<>
      <Heading action="+ Add a block" onAction={() => openEntry({ type: 'block', date: period.key, ...nextHour(isToday ? now : null) })}>Daily schedule</Heading>
      {plan.length === 0 ? <T kind="small">Give your most important work a start and an end.</T> : <Schedule list={plan} now={isToday ? now.getHours() * 60 + now.getMinutes() : null} />}
      </>} b={<>
      <Heading>{isToday ? 'To-do today' : 'To-do'}</Heading>
      {todo.map((e, i) => <EntryRow key={e.key} e={e} first={i === 0} />)}
      <AddLine label="+ Add a to-do" date={period.key} show={['todo', 'weekly', 'calendar']} />
      {rest.length > 0 && <><Heading>Due</Heading>{rest.map((e, i) => <EntryRow key={e.key} e={e} first={i === 0} />)}</>}
      {isToday && <LeftOver now={now} />}
      </>} />
    </View>
  );
}

const nextHour = (now: Date | null) => {
  const start = now ? Math.min(1380, (now.getHours() + 1) * 60) : 540;
  return { start, end: Math.min(1440, start + 60) };
};

/** Hours down the left, what fills them on the right, and a champagne line for the present moment. */
function Schedule({ list, now }: { list: Entry[]; now: number | null }) {
  const { hidden } = useMoney();
  const nextUp = now === null ? -1 : list.findIndex((e) => e.start !== undefined && (e.end ?? e.start) > now);
  return (
    <View>
      {list.map((e, i) => {
        const title = shownTitle(e, hidden);
        const live = now !== null && e.start !== undefined && e.start <= now && (e.end ?? e.start) > now;
        return (
          <View key={e.key}>
            {i === nextUp && !live && <Now at={now!} />}
            <Row gap={12} style={{ alignItems: 'stretch', marginBottom: 10 }}>
              <View style={{ width: 62, paddingTop: 15 }}>
                <T kind="small" color={C.ink}>{e.start === undefined ? 'Any time' : timeOf(e.start)}</T>
                {e.start !== undefined && e.end !== undefined && e.end > e.start && <T kind="small" style={{ fontSize: 12 }}>{timeOf(e.end)}</T>}
              </View>
              <Card pad={0} style={{ flex: 1, flexDirection: 'row', borderColor: live ? C.champagne : C.line, minHeight: 62 }}>
                <View style={{ width: 3, marginVertical: 12, marginLeft: 8, borderRadius: 2, backgroundColor: dotOf(e) }} />
                <Press onPress={() => openEntryOf(e)} label={`Open ${title}`} give={0.99} style={{ flex: 1, paddingVertical: 12, paddingLeft: 12, justifyContent: 'center', gap: 3 }}>
                  <Struck done={e.tick && e.done}>{title}</Struck>
                  {e.note ? <T kind="small" numberOfLines={3}>{e.note}</T> : null}
                  <Row wrap gap={6}>{live && <Tag title="Now" dot={C.champagne} />}{e.pillars.slice(0, 2).map((x) => <Tag key={x} title={folder(x).short} dot={folder(x).color} />)}</Row>
                </Press>
                {e.tick && <View style={{ justifyContent: 'center', paddingRight: 6, paddingLeft: 10 }}><Tick on={e.done} label={`${title}, ${e.done ? 'done' : 'not done'}`} onPress={() => void tick(e)} /></View>}
              </Card>
            </Row>
          </View>
        );
      })}
    </View>
  );
}

const Now = ({ at }: { at: number }) => <Row gap={8} style={{ marginBottom: 10 }}><T kind="small" color="#8A6C45" style={{ width: 62 }}>{timeOf(at)}</T><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.champagne }} /><View style={{ flex: 1, height: 1, backgroundColor: C.champagne }} /></Row>;

/** A plain line to type into. It stays open, so several can go in one after another. */
export function AddLine({ label, date, show, small }: { label: string; date: string; show: Surface[]; small?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const add = () => {
    const title = (text ?? '').trim();
    if (!title) return setText(null);
    void saveItem({ title, type: 'task', date, notes: '', pillars: [], show });
    cue('tap');
    setText('');
  };
  if (text === null) return <TextButton title={label} onPress={() => setText('')} />;
  return (
    <Row gap={4}>
      <TextInput
        accessibilityLabel={label.replace('+ ', '')} autoFocus value={text} onChangeText={setText} onSubmitEditing={add} submitBehavior="submit" onBlur={add} maxLength={120} returnKeyType="done" placeholder={small ? 'Add' : 'What needs doing?'} placeholderTextColor="#85796E"
        style={{ flex: 1, width: small ? 100 : undefined, minHeight: 44, fontFamily: F.body, fontSize: small ? 13 : 14, color: C.ink, borderBottomWidth: 1, borderColor: C.champagne, outlineWidth: 0, outlineStyle: 'solid' }}
      />
    </Row>
  );
}

/** Things from earlier days, which can come along or be let go. */
function LeftOver({ now }: { now: Date }) {
  const items = overdueItems(useAll('item'), now);
  const tasks = useAll('task');
  const late = leftBehind(tasks, 'daily', now);
  const s = useSettings();
  if (items.length + late.length === 0 || s.autoRollover) return null;
  const all = async () => {
    await bringForward();
    await saveAll('task', rollForward(tasks, 'daily', now));
    cue('done');
  };
  const rows = [...items.map((i) => ({ id: i.id, title: i.title, day: i.date, drop: () => deleteItem(i) })), ...late.map((t) => ({ id: t.id, title: t.title, day: t.due, drop: () => remove('task', t.id) }))];
  return (
    <>
      <Heading action="Move to today" onAction={() => void all()}>From earlier days</Heading>
      {rows.slice(0, 10).map((r, i) => (
        <Row key={r.id} gap={12} style={{ minHeight: 54, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
          <View style={{ flex: 1 }}><T kind="strong">{r.title}</T><T kind="small">from {fromDayKey(r.day).getDate()} {shortMonth(fromDayKey(r.day).getMonth())}</T></View>
          <TextButton title="Let go" color={C.soft} onPress={() => void r.drop()} />
        </Row>
      ))}
    </>
  );
}

/* ---------- a week or two, day by day ---------- */

const COLUMN = 168;
/** A tablet on its side shows all seven days at once. */
function useColumn() {
  const { broad, page } = useLayout();
  return broad ? Math.floor((page - GUTTER * 2 - 60) / 7) : COLUMN;
}

function Board({ period, now }: PageProps) {
  const entries = useAgenda(period.start, period.end, now);
  const [jump, setJump] = useState(false);
  const days = daysIn(period);
  const today = dayKey(now);
  const at = days.findIndex((d) => dayKey(d) === today);
  const column = useColumn();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (at > 0) scroller.current?.scrollTo({ x: at * (column + 10) - 8, animated: false });
  }, [at, column]);
  const last = days[days.length - 1]!;
  const ends = (d: Date) => `${weekdayName(d).slice(0, 3)} ${d.getDate()}`;
  return (
    <View>
      <Progress entries={entries} empty="An open week" />
      <Row between style={{ marginTop: 18 }}>
        <Row gap={0} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 22, backgroundColor: C.card }}>
          <IconButton name="chevron-left" label="Earlier" size={17} onPress={() => stepPeriod(-1)} />
          <T kind="strong" style={{ fontSize: 13 }}>{ends(days[0]!)} – {ends(last)}</T>
          <IconButton name="chevron-right" label="Later" size={17} onPress={() => stepPeriod(1)} />
        </Row>
        <TextButton title="Jump to date" onPress={() => setJump(true)} />
      </Row>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" snapToInterval={column + 10} decelerationRate="fast" style={{ marginHorizontal: -GUTTER, marginTop: 14 }} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 10, alignItems: 'flex-start' }}>
        {days.map((d) => <Column key={+d} d={d} width={column} today={dayKey(d) === today} list={entries.filter((e) => e.day === dayKey(d) && (e.on.includes('weekly') || e.on.includes('todo')))} />)}
      </ScrollView>
      <Rundown entries={entries} now={now} fortnight={period.tf === 'biweekly'} />
      <Sheet open={jump} title="Jump to date" onClose={() => setJump(false)}>
        <DatePick value={dayKey(period.start)} onPick={(k) => (jumpTo(fromDayKey(k)), setJump(false))} />
        <Row><TextButton title="Back to now" onPress={() => (toToday(), setJump(false))} /></Row>
      </Sheet>
    </View>
  );
}

function Column({ d, width, today, list }: { d: Date; width: number; today: boolean; list: Entry[] }) {
  const { hidden } = useMoney();
  return (
    <View style={{ width, minHeight: 220, borderWidth: 1, borderColor: today ? C.champagne : C.line, borderRadius: 16, backgroundColor: C.card, padding: 13, paddingBottom: 4 }}>
      <Press onPress={() => zoomTo('daily', d)} label={`${weekdayName(d)} ${d.getDate()} ${monthName(d.getMonth())}. Open day`} hitSlop={0} style={{ paddingBottom: 9, borderBottomWidth: 1, borderColor: C.line }}>
        <T kind="micro">{today ? 'Today' : weekdayName(d)}</T>
        <T kind="title">{d.getDate()} {shortMonth(d.getMonth())}</T>
      </Press>
      {list.map((e) => {
        const title = shownTitle(e, hidden);
        return (
          <Row key={e.key} gap={0} style={{ minHeight: 44, alignItems: 'flex-start', paddingTop: 3 }}>
            {e.tick ? <View style={{ marginRight: -8 }}><Tick on={e.done} color={e.type === 'deadline' ? C.oxblood : undefined} label={`${title}, ${e.done ? 'done' : 'not done'}`} onPress={() => void tick(e)} /></View> : <View style={{ width: 25, height: 44, justifyContent: 'center' }}><View style={{ width: 7, height: 7, borderRadius: 4, marginLeft: 7, backgroundColor: dotOf(e) }} /></View>}
            <Press onPress={() => openEntryOf(e)} label={`Open ${title}`} hitSlop={0} give={0.99} style={{ flex: 1, minHeight: 44, justifyContent: 'center', paddingVertical: 4 }}>
              <Struck done={e.tick && e.done} style={{ fontSize: 13, lineHeight: 17 }}>{title}</Struck>
              {e.start !== undefined && <T kind="small" style={{ fontSize: 11.5, lineHeight: 15 }}>{timeRange(e.start, e.end)}</T>}
            </Press>
          </Row>
        );
      })}
      <AddLine small label="+ Add" date={dayKey(d)} show={['weekly', 'todo', 'calendar']} />
    </View>
  );
}

/** Deadlines still ahead, and commitments to other people. */
function Rundown({ entries, now, fortnight }: { entries: Entry[]; now: Date; fortnight: boolean }) {
  const today = dayKey(now);
  const list = entries.filter((e) => (e.on.includes('rundown') || (e.pillars.includes('social') && e.type === 'event')) && !e.done);
  const open = list.filter((e) => e.day >= today || e.tick);
  return (
    <>
      <Heading action="+ Add" onAction={() => openEntry({ type: 'deadline', date: +now >= +fromDayKey(entries[0]?.day ?? today) ? today : (entries[0]?.day ?? today) })}>{fortnight ? "This fortnight's rundown" : "This week's rundown"}</Heading>
      <Card style={{ paddingVertical: 8 }}>{open.length === 0 ? <T kind="small" style={{ paddingVertical: 10 }}>No deadlines or commitments left in this time.</T> : open.map((e, i) => <EntryRow key={e.key} e={e} first={i === 0} showDay />)}</Card>
    </>
  );
}

/* ---------- a year ---------- */

function Year({ period, now }: PageProps) {
  const y = period.start.getFullYear();
  const entries = useAgenda(period.start, period.end, now);
  const { tablet } = useLayout();
  return (
    <View>
      <Progress entries={entries} empty="A year to fill" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 22 }}>
        {Array.from({ length: 12 }, (_, m) => {
          const p = periodOf('monthly', new Date(y, m, 1));
          const g = progressOf(entries.filter((e) => fromDayKey(e.day).getMonth() === m));
          const current = +p.start <= +now && +p.end > +now;
          return (
            <Press key={m} label={`${monthName(m)}, ${g.done} of ${g.total} done. Open month`} onPress={() => zoomTo('monthly', p.start)} style={{ width: tablet ? '23.8%' : '31.3%', minHeight: 96, borderRadius: 14, padding: 13, justifyContent: 'space-between', backgroundColor: C.card, borderWidth: 1, borderColor: current ? C.champagne : C.line }}>
              <T kind="micro">{shortMonth(m)}</T>
              <View style={{ gap: 7 }}><T kind="title">{g.total ? `${g.done}/${g.total}` : '–'}</T><Meter label={monthName(m)} value={g.done} max={g.total} h={2} /></View>
            </Press>
          );
        })}
      </View>
    </View>
  );
}
