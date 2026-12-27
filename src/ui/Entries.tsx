import { View } from 'react-native';
import { celebrateDay } from '../data/dayDone';
import { toggleEntry } from '../data/planner';
import { all } from '../data/store';
import { shownTitle, useAgenda } from '../data/useAgenda';
import type { ItemType, Pillar } from '../data/types';
import { type Entry, timeRange } from '../lib/agenda';
import { dayKey, fromDayKey, shortMonth, weekdayName } from '../lib/time';
import { cue } from '../platform/feedback';
import { Heading, Press, Row, Struck, T, Tag, TextButton, Tick } from './kit';
import { folder, go, type PageProps } from './nav';
import { openEntry } from './entryStore';
import { C } from './theme';
import { useMoney } from './useMoney';

export const dotOf = (e: { pillars: Pillar[] }) => (e.pillars[0] ? folder(e.pillars[0]).color : C.champagne);

export async function tick(e: Entry) {
  if (!e.done) cue('done');
  else cue('tap');
  await toggleEntry(e);
  if (!e.done) celebrateDay(e);
}

/** Opens the entry itself, or the page that holds the record behind it. */
export function openEntryOf(e: Entry) {
  if (e.from === 'item') {
    const item = all('item').find((i) => i.id === e.id);
    if (item) openEntry(item);
  } else if (e.from === 'opportunity') go('content');
  else if (e.pillars[0]) go(e.pillars[0]);
}

const dayLabel = (k: string) => `${weekdayName(fromDayKey(k)).slice(0, 3)} ${fromDayKey(k).getDate()} ${shortMonth(fromDayKey(k).getMonth())}`;

/** One line on any list. The tick changes the single record behind it, so every other list follows. */
export function EntryRow({ e, first, showDay, showPillar = true }: { e: Entry; first?: boolean; showDay?: boolean; showPillar?: boolean }) {
  const { hidden } = useMoney();
  const title = shownTitle(e, hidden);
  const sub = [showDay && dayLabel(e.day), timeRange(e.start, e.end), e.note].filter(Boolean).join(' · ');
  return (
    <Row gap={6} style={{ minHeight: 56, paddingVertical: 7, borderTopWidth: first ? 0 : 1, borderColor: C.line }}>
      {e.tick ? <Tick on={e.done} label={`${title}, ${e.done ? 'done' : 'not done'}`} color={e.type === 'deadline' ? C.oxblood : undefined} onPress={() => void tick(e)} /> : <View style={{ width: 33, alignItems: 'center', paddingRight: 11 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotOf(e) }} /></View>}
      <Press onPress={() => openEntryOf(e)} give={0.99} label={`Open ${title}`} style={{ flex: 1, justifyContent: 'center', minHeight: 42 }}>
        <Struck done={e.tick && e.done}>{title}</Struck>
        {sub ? <T kind="small" numberOfLines={2}>{sub}</T> : null}
      </Press>
      {showPillar && e.pillars[0] && <Tag title={folder(e.pillars[0]).short} dot={dotOf(e)} />}
    </Row>
  );
}

/** Quick entries filed under one pillar, for the time that page is showing. */
export function Planned({ pillar, period, now }: PageProps & { pillar: Pillar }) {
  const list = useAgenda(period.start, period.end, now).filter((e) => e.from === 'item' && e.pillars.includes(pillar));
  const day = +now >= +period.start && +now < +period.end ? dayKey(now) : dayKey(period.start);
  const add = (type: ItemType = 'task') => openEntry({ date: day, type, pillars: [pillar] });
  if (!list.length) return <TextButton title="+ Plan something here" onPress={() => add()} />;
  return (
    <View>
      <Heading action="+ Add" onAction={() => add()}>Planned</Heading>
      {list.slice(0, 12).map((e, i) => <EntryRow key={e.key} e={e} first={i === 0} showDay={period.tf !== 'daily'} showPillar={false} />)}
    </View>
  );
}
