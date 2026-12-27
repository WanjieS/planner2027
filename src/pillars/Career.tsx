import { useState } from 'react';
import { View } from 'react-native';
import { remove, save, saveAll, saveSettings, useAll, useSettings } from '../data/store';
import type { Horizon, Task } from '../data/types';
import { newId } from '../lib/id';
import { currentDue, DAILY_MAX, leftBehind, rollForward, roomFor } from '../lib/tasks';
import { dayKey, daysIn, fromDayKey, monthName, periodOf, shiftPeriod, shortMonth, weekdayName } from '../lib/time';
import { cue } from '../platform/feedback';
import { celebrate } from '../ui/Celebrate';
import { Planned } from '../ui/Entries';
import { OpportunityCard } from './Opportunities';
import { Split } from '../ui/layout';
import { Button, Check, Empty, Field, Heading, Hero, Meter, Press, Row, Steps, Struck, T, TextButton, Tick, Toggle } from '../ui/kit';
import { type PageProps, zoomTo } from '../ui/nav';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { SwipeRow } from '../ui/SwipeRow';
import { C, F } from '../ui/theme';

const WORDS: Record<Horizon, { title: string; ask: string; empty: string; from: string }> = {
  daily: { title: 'Top five for the day', ask: 'Add one of your five', empty: 'Pick up to five tasks that matter most.', from: 'earlier days' },
  biweekly: { title: 'This sprint', ask: 'Add to the sprint', empty: 'What should be true two weeks from now?', from: 'the last sprint' },
  monthly: { title: 'Big deliverables', ask: 'Add a deliverable', empty: 'Name the big thing, then break it into steps.', from: 'earlier months' },
};

export function Career({ period, now }: PageProps) {
  return (
    <View>
      <Split weight={1.2} a={period.tf === 'weekly' ? <Week period={period} now={now} /> : period.tf === 'yearly' ? <Year period={period} now={now} /> : <Board horizon={period.tf} due={period.key} now={now} />}
        b={<><Planned pillar="career" period={period} now={now} /><OpportunityCard /></>} />
    </View>
  );
}

async function toggle(t: Task, siblings: Task[]) {
  const doneAt = t.doneAt ? undefined : Date.now();
  await save('task', { ...t, doneAt });
  if (!doneAt) return;
  const rest = siblings.filter((x) => x.id !== t.id && !x.doneAt);
  if (rest.length === 0) celebrate(siblings.length > 1 ? `All ${siblings.length} done` : 'Done');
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
      <Hero label={w.title} value={`${done} of ${mine.length}`} note={mine.length === 0 ? 'Nothing planned yet' : done === mine.length ? 'All done' : `${mine.length - done} left to do`}>
        {mine.length > 0 && <Steps label="Finished" value={done} max={mine.length} />}
      </Hero>
      <View style={{ marginTop: 12 }}>
        {mine.length === 0 ? <View style={{ marginTop: 8 }}><Empty title="No tasks yet" body={w.empty} /></View> : mine.map((t, i) => (
          <View key={t.id} style={i ? { borderTopWidth: 1, borderColor: C.line } : null}>
            <SwipeRow label={t.title} right={{ label: t.doneAt ? 'Not done' : 'Done', color: C.camel, run: () => void toggle(t, mine) }} left={t.doneAt ? undefined : { label: horizon === 'daily' ? 'Tomorrow' : 'Next one', color: C.parchment, run: () => later(t) }}>
              <TaskRow task={t} onToggle={() => void toggle(t, mine)} onOpen={() => setOpen(t.id)} />
            </SwipeRow>
          </View>
        ))}
      </View>
      {room > 0 ? (
        <Row gap={10} style={{ marginTop: 16, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}><Field label={horizon === 'daily' ? `${w.ask}, ${room} left` : w.ask} value={title} onChangeText={setTitle} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" maxLength={120} /></View>
          <Button icon="plus" title="" label="Add" onPress={add} disabled={!title.trim()} />
        </Row>
      ) : <T kind="small" style={{ marginTop: 14 }}>That is your {DAILY_MAX} for the day.</T>}
      {mine.length > 0 && <T kind="small" style={{ marginTop: 12 }}>Swipe right to finish a task, left to move it on.</T>}

      {late.length > 0 && (
        <>
          <Heading action={room > 0 ? 'Bring all' : undefined} onAction={() => void saveAll('task', rollForward(tasks, horizon, now))}>{`Left from ${w.from}`}</Heading>
          {room <= 0 && <T kind="small" style={{ marginBottom: 6 }}>Finish or move one of today's five to make room.</T>}
          {late.map((t) => (
            <SwipeRow key={t.id} label={t.title} right={room > 0 ? { label: 'Bring over', color: C.parchment, run: () => bring(t) } : undefined} left={{ label: 'Let go', color: C.line, run: () => void remove('task', t.id) }}>
              <Row style={{ backgroundColor: C.parchment, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6, marginBottom: 8, minHeight: 52 }}>
                <View style={{ flex: 1 }}><T kind="strong">{t.title}</T><T kind="small">from {fromDayKey(t.due).getDate()} {shortMonth(fromDayKey(t.due).getMonth())}</T></View>
                {room > 0 && <TextButton title="Bring over" onPress={() => bring(t)} />}
              </Row>
            </SwipeRow>
          ))}
        </>
      )}
      {isNow && <View style={{ marginTop: 18 }}><Toggle title="Carry unfinished tasks over automatically" note="When off, you choose which ones to bring over." value={s.autoRollover} onChange={(autoRollover) => void saveSettings({ autoRollover })} /></View>}
      <Sheet open={!!open} title={open ? 'Edit' : ''} onClose={() => setOpen(null)}>{open && <TaskForm key={open.id} task={open} onClose={() => setOpen(null)} />}</Sheet>
    </View>
  );
}

function TaskRow({ task: t, onToggle, onOpen }: { task: Task; onToggle: () => void; onOpen: () => void }) {
  const steps = t.steps.length;
  const done = t.steps.filter((x) => x.done).length;
  return (
    <Row gap={4} style={{ paddingVertical: 6, minHeight: 58, backgroundColor: C.canvas }}>
      <Tick on={!!t.doneAt} onPress={onToggle} label={`${t.title}, ${t.doneAt ? 'done' : 'not done'}`} />
      <Press onPress={onOpen} label={`Edit ${t.title}`} give={0.99} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
        <Struck done={!!t.doneAt}>{t.title}</Struck>
        {(steps > 0 || t.rolled > 0) && <T kind="small">{[steps > 0 && `${done} of ${steps} steps`, t.rolled > 0 && `moved ${t.rolled} ${t.rolled === 1 ? 'time' : 'times'}`].filter(Boolean).join(' · ')}</T>}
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
          <Press quiet onPress={() => (cue('done'), void set({ steps: task.steps.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)) }))} label={x.title} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Check on={x.done} /></Press>
          <T style={{ flex: 1 }}>{x.title}</T>
          <TextButton title="Remove" onPress={() => void set({ steps: task.steps.filter((y) => y.id !== x.id) })} />
        </Row>
      ))}
      <Field label="Add a step" value={step} onChangeText={setStep} maxLength={100} returnKeyType="done" submitBehavior="submit" onSubmitEditing={() => {
        if (step.trim()) void set({ steps: [...task.steps, { id: newId(), title: step.trim(), done: false }] });
        setStep('');
      }} />
      <Button title="Save" disabled={!title.trim()} onPress={() => void set({ title: title.trim() }).then(onClose)} />
      <TextButton color={C.soft} title="Delete task" onPress={() => void remove('task', task.id).then(onClose)} />
    </>
  );
}

function Week({ period, now }: PageProps) {
  const from = +period.start;
  const tasks = useAll('task').filter((t) => t.horizon === 'daily' && +fromDayKey(t.due) >= from && +fromDayKey(t.due) < +period.end);
  const done = tasks.filter((t) => t.doneAt).length;
  return (
    <View>
      <Hero label="Tasks this week" value={`${done} of ${tasks.length}`} note={tasks.length ? 'done' : 'Nothing planned yet'}>
        {tasks.length > 0 && <Meter label="Finished" value={done} max={tasks.length} color={C.soft} />}
      </Hero>
      <View style={{ marginTop: 12 }}>
        {daysIn(period).map((d, i) => {
          const k = dayKey(d);
          const day = tasks.filter((t) => t.due === k);
          const ticked = day.filter((t) => t.doneAt).length;
          const today = k === dayKey(now);
          return (
            <Press key={k} onPress={() => zoomTo('daily', d)} give={0.99} label={`${weekdayName(d)}, ${ticked} of ${day.length} done. Open day`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <View style={{ width: 48, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: today ? C.champagne : C.line, backgroundColor: C.card }}>
                <T kind="small" color={C.ink} style={{ fontSize: 12, lineHeight: 15 }}>{weekdayName(d).slice(0, 3)}</T>
                <T kind="strong" style={{ fontFamily: F.serif, fontSize: 21, lineHeight: 25 }}>{d.getDate()}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T kind="strong">{day.length ? `${ticked} of ${day.length} done` : 'Nothing planned'}</T>
                {day.length > 0 && <T kind="small" numberOfLines={1}>{day.map((t) => t.title).join(', ')}</T>}
              </View>
              <Icon name="chevron-right" color={C.soft} />
            </Press>
          );
        })}
      </View>
    </View>
  );
}

function Year({ period, now }: PageProps) {
  const y = period.start.getFullYear();
  const tasks = useAll('task').filter((t) => t.horizon === 'monthly' && fromDayKey(t.due).getFullYear() === y);
  const finished = tasks.filter((t) => t.doneAt).length;
  return (
    <View>
      <Hero label="Milestones this year" value={`${finished} of ${tasks.length}`} note={tasks.length ? 'done' : 'Nothing planned yet'}>
        {tasks.length > 0 && <Meter label="Finished" value={finished} max={tasks.length} color={C.soft} />}
      </Hero>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 20 }}>
        {Array.from({ length: 12 }, (_, m) => {
          const p = periodOf('monthly', new Date(y, m, 1));
          const mine = tasks.filter((t) => t.due === p.key);
          const done = mine.filter((t) => t.doneAt).length;
          const current = y === now.getFullYear() && m === now.getMonth();
          return (
            <Press key={m} label={`${monthName(m)}, ${done} of ${mine.length} done. Open month`} onPress={() => zoomTo('monthly', p.start)} style={{ width: '31.5%', minHeight: 88, borderRadius: 14, padding: 12, justifyContent: 'space-between', backgroundColor: C.card, borderWidth: 1, borderColor: current ? C.champagne : C.line }}>
              <T kind="small" color={C.ink}>{shortMonth(m)}</T>
              <T kind="title">{mine.length ? `${done}/${mine.length}` : '–'}</T>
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
  return { big: tasks.length ? `${done}/${tasks.length}` : '', small: tasks.length ? 'tasks done' : 'nothing planned' };
}
