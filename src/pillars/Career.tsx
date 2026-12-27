import { useState } from 'react';
import { View } from 'react-native';
import { remove, save, saveAll, saveSettings, useAll, useSettings } from '../data/store';
import type { Horizon, Task } from '../data/types';
import { newId } from '../lib/id';
import { currentDue, DAILY_MAX, leftBehind, rollForward, roomFor } from '../lib/tasks';
import { dayKey, daysIn, fromDayKey, monthName, periodOf, shiftPeriod, shortMonth, weekdayName } from '../lib/time';
import { cue } from '../platform/feedback';
import { celebrate } from '../ui/Celebrate';
import { Bloom, Cut, Empty, Field, Heading, Meter, Press, Ribbon, Row, T, Tag, TextButton, Toggle } from '../ui/kit';
import { type PageProps, zoomTo } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { SwipeRow } from '../ui/SwipeRow';
import { C } from '../ui/theme';

const WORDS: Record<Horizon, { title: string; ask: string; empty: string; from: string }> = {
  daily: { title: 'Five that matter', ask: 'Add one of your five', empty: 'Pick up to five things that would make today a good one.', from: 'earlier days' },
  biweekly: { title: 'This sprint', ask: 'Add to the sprint', empty: 'What should be true two weeks from now?', from: 'the last sprint' },
  monthly: { title: 'Big deliverables', ask: 'Add a deliverable', empty: 'Name the big thing, then break it into steps.', from: 'earlier months' },
};

export function Career({ period, now }: PageProps) {
  if (period.tf === 'weekly') return <Week period={period} now={now} />;
  if (period.tf === 'yearly') return <Year period={period} now={now} />;
  return <Board horizon={period.tf} due={period.key} now={now} />;
}

async function toggle(t: Task, siblings: Task[]) {
  const doneAt = t.doneAt ? undefined : Date.now();
  await save('task', { ...t, doneAt });
  if (!doneAt) return;
  const rest = siblings.filter((x) => x.id !== t.id && !x.doneAt);
  if (rest.length === 0) celebrate(t.horizon === 'monthly' ? 'bow' : 'star', siblings.length > 1 ? 'Every single one. Done!' : 'Done and dusted!');
  else cue('done');
}

function Board({ horizon, due, now }: { horizon: Horizon; due: string; now: Date }) {
  const tasks = useAll('task');
  const s = useSettings();
  const [title, setTitle] = useState('');
  const [openId, setOpen] = useState<string | null>(null);
  const mine = tasks.filter((t) => t.horizon === horizon && t.due === due).sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || a.createdAt - b.createdAt);
  const isNow = due === currentDue(horizon, now);
  const late = isNow ? leftBehind(tasks, horizon, now) : [];
  const room = roomFor(tasks, horizon, due);
  const done = mine.filter((t) => t.doneAt).length;
  const w = WORDS[horizon];
  const add = () => {
    if (!title.trim() || room <= 0) return;
    void save('task', { id: newId(), title: title.trim(), horizon, due, rolled: 0, steps: [], createdAt: Date.now() });
    setTitle('');
    cue('tap');
  };
  const bring = (t: Task) => void save('task', { ...t, due, rolled: t.rolled + 1 });
  const later = (t: Task) => {
    const next = shiftPeriod(periodOf(horizon, fromDayKey(t.due)), 1).key;
    if (roomFor(tasks, horizon, next) > 0) void save('task', { ...t, due: next, rolled: t.rolled + 1 });
  };
  const open = tasks.find((t) => t.id === openId);
  return (
    <View>
      <Row between style={{ marginTop: 8 }}><T kind="title">{w.title}</T>{mine.length > 0 && <T kind="hand">{done} of {mine.length}</T>}</Row>
      {mine.length > 0 && <View style={{ marginTop: 8 }}><Meter label="Finished" value={done} max={mine.length} color={C.sage} /></View>}
      <Cut fill={C.cream} seed={4} pad={12} style={{ marginTop: 14 }}>
        {mine.length === 0 ? <Empty sticker="case" title="A clean list" body={w.empty} /> : mine.map((t) => (
          <SwipeRow key={t.id} label={t.title} right={{ label: t.doneAt ? 'Not done' : 'Done', color: C.sage, run: () => void toggle(t, mine) }} left={t.doneAt ? undefined : { label: horizon === 'daily' ? 'Tomorrow' : 'Next one', color: C.butter, run: () => later(t) }}>
            <TaskRow task={t} onToggle={() => void toggle(t, mine)} onOpen={() => setOpen(t.id)} />
          </SwipeRow>
        ))}
      </Cut>
      {room > 0 ? (
        <View style={{ marginTop: 14, gap: 8 }}>
          <Field label={horizon === 'daily' ? `${w.ask}, ${room} left` : w.ask} value={title} onChangeText={setTitle} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" maxLength={120} />
          <Ribbon small title="Add" onPress={add} disabled={!title.trim()} />
        </View>
      ) : <T kind="hand" center style={{ marginTop: 14 }}>That is your {DAILY_MAX}. Anything more can wait.</T>}
      {mine.length > 0 && <T kind="small" center style={{ marginTop: 10 }}>Swipe right when it is done, left to move it on.</T>}

      {late.length > 0 && (
        <>
          <Heading action={room > 0 ? 'Bring all' : undefined} onAction={() => void saveAll('task', rollForward(tasks, horizon, now))}>{`Left from ${w.from}`}</Heading>
          {room <= 0 && <T kind="small" style={{ marginBottom: 6 }}>Finish or move one of today's five to make room.</T>}
          {late.map((t) => (
            <SwipeRow key={t.id} label={t.title} right={room > 0 ? { label: 'Bring over', color: C.pastel, run: () => bring(t) } : undefined} left={{ label: 'Let go', color: C.line, run: () => void remove('task', t.id) }}>
              <Row style={{ backgroundColor: C.blush, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 8, minHeight: 52 }}>
                <View style={{ flex: 1 }}><T kind="strong">{t.title}</T><T kind="small">from {fromDayKey(t.due).getDate()} {shortMonth(fromDayKey(t.due).getMonth())}</T></View>
                {room > 0 && <TextButton title="Bring over" onPress={() => bring(t)} />}
              </Row>
            </SwipeRow>
          ))}
        </>
      )}
      {isNow && <View style={{ marginTop: 18 }}><Toggle title="Bring leftovers over by myself" note="Off means BLOOM asks. On moves them each time you open it." value={s.autoRollover} onChange={(autoRollover) => void saveSettings({ autoRollover })} /></View>}
      <Sheet open={!!open} title={open ? 'Edit' : ''} onClose={() => setOpen(null)}>{open && <TaskForm key={open.id} task={open} onClose={() => setOpen(null)} />}</Sheet>
    </View>
  );
}

function TaskRow({ task: t, onToggle, onOpen }: { task: Task; onToggle: () => void; onOpen: () => void }) {
  const steps = t.steps.length;
  const done = t.steps.filter((x) => x.done).length;
  return (
    <Row gap={10} style={{ paddingVertical: 6, minHeight: 52, backgroundColor: C.cream }}>
      <Press quiet onPress={onToggle} label={`${t.title}, ${t.doneAt ? 'done' : 'not done'}`} accessibilityRole="checkbox" accessibilityState={{ checked: !!t.doneAt }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Bloom on={!!t.doneAt} /></Press>
      <Press onPress={onOpen} label={`Edit ${t.title}`} squish={0.98} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
        <T kind="strong" style={t.doneAt ? { textDecorationLine: 'line-through', textDecorationColor: C.rouge, color: C.soft } : null}>{t.title}</T>
        {(steps > 0 || t.rolled > 0) && <Row gap={6} style={{ marginTop: 3 }}>{steps > 0 && <Tag title={`${done} of ${steps} steps`} />}{t.rolled > 0 && <Tag title={`moved ${t.rolled} ${t.rolled === 1 ? 'time' : 'times'}`} color={C.butter} />}</Row>}
      </Press>
    </Row>
  );
}

function TaskForm({ task, onClose }: { task: Task; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [step, setStep] = useState('');
  const set = (patch: Partial<Task>) => save('task', { ...task, ...patch });
  return (
    <>
      <Field label="Task" value={title} onChangeText={setTitle} maxLength={120} multiline />
      <T kind="title">Steps</T>
      {task.steps.map((x) => (
        <Row key={x.id}>
          <Press quiet onPress={() => (cue('done'), void set({ steps: task.steps.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)) }))} label={x.title} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Bloom on={x.done} size={26} /></Press>
          <T style={{ flex: 1 }}>{x.title}</T>
          <TextButton title="Remove" onPress={() => void set({ steps: task.steps.filter((y) => y.id !== x.id) })} />
        </Row>
      ))}
      <Field label="Add a step" value={step} onChangeText={setStep} maxLength={100} returnKeyType="done" submitBehavior="submit" onSubmitEditing={() => {
        if (step.trim()) void set({ steps: [...task.steps, { id: newId(), title: step.trim(), done: false }] });
        setStep('');
      }} />
      <Ribbon title="Save" disabled={!title.trim()} onPress={() => void set({ title: title.trim() }).then(onClose)} />
      <TextButton title="Delete task" onPress={() => void remove('task', task.id).then(onClose)} />
    </>
  );
}

function Week({ period, now }: PageProps) {
  const tasks = useAll('task').filter((t) => t.horizon === 'daily');
  return (
    <View>
      <T kind="title" style={{ marginTop: 8, marginBottom: 10 }}>The week in fives</T>
      {daysIn(period).map((d, i) => {
        const k = dayKey(d);
        const day = tasks.filter((t) => t.due === k);
        const today = k === dayKey(now);
        return (
          <Press key={k} onPress={() => zoomTo('daily', d)} squish={0.98} label={`${weekdayName(d)}, ${day.filter((t) => t.doneAt).length} of ${day.length} done. Open day`} style={{ marginBottom: 10 }}>
            <Cut fill={today ? C.pastel : C.cream} seed={i + 1} pad={13}>
              <Row between>
                <View style={{ flex: 1 }}>
                  <T kind="strong">{weekdayName(d)} {d.getDate()}</T>
                  <T kind="small" numberOfLines={2} color={C.soft}>{day.length ? day.map((t) => t.title).join(', ') : 'Nothing planned'}</T>
                </View>
                <Row gap={3} style={{ width: 98 }}>{Array.from({ length: DAILY_MAX }, (_, n) => <View key={n} style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: n < day.length ? C.burgundy : C.cherry, borderStyle: n < day.length ? 'solid' : 'dashed', backgroundColor: n < day.filter((t) => t.doneAt).length ? C.sage : 'transparent' }} />)}</Row>
              </Row>
            </Cut>
          </Press>
        );
      })}
    </View>
  );
}

function Year({ period, now }: PageProps) {
  const tasks = useAll('task').filter((t) => t.horizon === 'monthly');
  const y = period.start.getFullYear();
  return (
    <View>
      <T kind="title" style={{ marginTop: 8, marginBottom: 12 }}>Milestones by month</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
        {Array.from({ length: 12 }, (_, m) => {
          const p = periodOf('monthly', new Date(y, m, 1));
          const mine = tasks.filter((t) => t.due === p.key);
          const done = mine.filter((t) => t.doneAt).length;
          const current = y === now.getFullYear() && m === now.getMonth();
          return (
            <Press key={m} label={`${monthName(m)}, ${done} of ${mine.length} done. Open month`} onPress={() => zoomTo('monthly', p.start)} style={{ width: '31%' }}>
              <Cut edge="stamp" fill={current ? C.butter : mine.length && done === mine.length ? C.sage : C.cream} pad={12} style={{ minHeight: 92 }}>
                <T kind="hand">{shortMonth(m)}</T>
                <T kind="title" style={{ marginTop: 4 }}>{mine.length ? `${done}/${mine.length}` : '-'}</T>
              </Cut>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

export function useCareerGlance({ period }: PageProps) {
  const tasks = useAll('task').filter((t) => {
    const at = fromDayKey(t.due);
    return +at >= +period.start && +at < +period.end;
  });
  const done = tasks.filter((t) => t.doneAt).length;
  return { big: tasks.length ? `${done}/${tasks.length}` : '0', small: tasks.length ? 'tasks done' : 'nothing planned' };
}
