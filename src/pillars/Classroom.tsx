import { useState } from 'react';
import { Linking, View } from 'react-native';
import { syncClassroom } from '../data/connections';
import { useAll, useSettings } from '../data/store';
import type { Classwork } from '../data/types';
import { clock, dayDiff, shortMonth } from '../lib/time';
import { openConnection } from '../ui/connectStore';
import { Icon } from '../ui/Icon';
import { Card, Heading, Press, T, TextButton } from '../ui/kit';
import { C } from '../ui/theme';

function dueLine(w: Classwork, now: Date): string {
  if (!w.due) return 'No due date';
  const d = dayDiff(now, new Date(w.due));
  const day = d === 0 ? 'today' : d === 1 ? 'tomorrow' : `${new Date(w.due).getDate()} ${shortMonth(new Date(w.due).getMonth())}`;
  return `${w.due < +now ? 'Was due' : 'Due'} ${day}, ${clock(w.due)}`;
}

/** Set work from Google Classroom. Handing in happens there, so rows open Classroom. */
export function ClassroomWork({ now }: { now: Date }) {
  const s = useSettings().classroom;
  const list = useAll('classwork');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!s.on) return (
    <>
      <Heading>Google Classroom</Heading>
      <Card fill={C.parchment}><T style={{ color: C.soft }}>Connect Classroom to see your coursework here, with due dates in your week and calendar.</T><TextButton title="Connect Google Classroom" onPress={() => openConnection('classroom')} /></Card>
    </>
  );
  const open = list.filter((w) => !w.done).sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity));
  const late = open.filter((w) => w.due && w.due < +now);
  const next = open.filter((w) => !late.includes(w));
  const done = list.filter((w) => w.done);
  const sync = async () => {
    setBusy(true);
    await syncClassroom().catch(() => {});
    setBusy(false);
  };
  return (
    <>
      <Heading action={busy ? 'Reading...' : 'Refresh'} onAction={() => !busy && void sync()}>Google Classroom</Heading>
      {s.problem && <T kind="small" color={C.oxblood}>{s.problem}</T>}
      {open.length === 0 && <T kind="small">Nothing left to hand in.</T>}
      <Group title="Not handed in" rows={late} now={now} late />
      <Group title="Coming up" rows={all ? next : next.slice(0, 5)} now={now} />
      {next.length > 5 && !all && <TextButton title={`Show all ${next.length}`} onPress={() => setAll(true)} />}
      {done.length > 0 && <T kind="small" style={{ marginTop: 10 }}>{done.length} handed in over the last month</T>}
    </>
  );
}

function Group({ title, rows, now, late }: { title: string; rows: Classwork[]; now: Date; late?: boolean }) {
  if (!rows.length) return null;
  return (
    <View style={{ marginTop: 10 }}>
      <T kind="micro" style={{ marginBottom: 2 }}>{title}</T>
      {rows.map((w, i) => (
        <Press key={w.id} quiet={!w.url} onPress={() => w.url && void Linking.openURL(w.url).catch(() => {})} label={`${w.title}, ${w.course}, ${dueLine(w, now)}${w.url ? '. Open in Classroom' : ''}`} give={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
          <View style={{ flex: 1 }}><T kind="strong" numberOfLines={2}>{w.title}</T><T kind="small" numberOfLines={2} color={late ? C.oxblood : C.soft}>{w.course} · {dueLine(w, now)}</T></View>
          {w.url && <Icon name="external-link" size={16} color={C.soft} weight={1.5} />}
        </Press>
      ))}
    </View>
  );
}
