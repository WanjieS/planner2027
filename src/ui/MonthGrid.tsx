import { useState } from 'react';
import { View } from 'react-native';
import { shownTitle, useAgenda } from '../data/useAgenda';
import type { Entry } from '../lib/agenda';
import { addDays, dayKey, fromDayKey, monthName, weekdayName } from '../lib/time';
import { LETTERS, weeksOf } from './DatePick';
import { dotOf, EntryRow } from './Entries';
import { openEntry } from './entryStore';
import { Heading, Press, Row, T } from './kit';
import { Split, useLayout } from './layout';
import { C } from './theme';
import { useMoney } from './useMoney';

/** A month of hairline cells. Dots on a phone, small tags where there is room, and the picked day below. */
export function MonthGrid({ month, now, keep = () => true }: { month: Date; now: Date; keep?: (e: Entry) => boolean }) {
  const { hidden } = useMoney();
  const { tablet: wide } = useLayout();
  const weeks = weeksOf(month);
  const entries = useAgenda(weeks[0]![0]!, addDays(weeks[weeks.length - 1]![6]!, 1), now).filter((e) => e.on.includes('calendar') && keep(e));
  const today = dayKey(now);
  const inside = (k: string) => fromDayKey(k).getMonth() === month.getMonth() && fromDayKey(k).getFullYear() === month.getFullYear();
  const [picked, setPicked] = useState(today);
  const day = inside(picked) ? picked : inside(today) ? today : dayKey(new Date(month.getFullYear(), month.getMonth(), 1));
  const list = entries.filter((e) => e.day === day);
  const d = fromDayKey(day);
  return (
    <Split broadOnly weight={2.1} a={<>
      <Row gap={0} style={{ marginBottom: 6 }}>{LETTERS.map((l, i) => <T key={i} kind="micro" center style={{ flex: 1 }}>{l}</T>)}</Row>
      <View style={{ borderTopWidth: 1, borderLeftWidth: 1, borderColor: C.cell, backgroundColor: C.card }}>
        {weeks.map((w) => (
          <View key={+w[0]!} style={{ flexDirection: 'row' }}>
            {w.map((x) => {
              const k = dayKey(x);
              const mine = entries.filter((e) => e.day === k);
              const on = k === day;
              // One dot for each kind of thing, not for each thing.
              const dots = [...new Set(mine.map(dotOf))].slice(0, 4);
              return (
                <Press key={k} hitSlop={0} give={1} onPress={() => setPicked(k)} label={`${weekdayName(x)} ${x.getDate()} ${monthName(x.getMonth())}, ${mine.length} ${mine.length === 1 ? 'entry' : 'entries'}`} accessibilityState={{ selected: on }} style={{ flex: 1, minWidth: 0, minHeight: wide ? 92 : 62, padding: 5, borderRightWidth: 1, borderBottomWidth: 1, borderColor: C.cell, backgroundColor: on ? C.canvas : C.card }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', backgroundColor: k === today ? C.obsidian : 'transparent' }}>
                    <T maxFontSizeMultiplier={1.1} style={{ fontSize: 13 }} color={k === today ? C.ivory : inside(k) ? C.ink : '#B9ADA0'}>{x.getDate()}</T>
                  </View>
                  {wide ? <View style={{ gap: 2, marginTop: 3, opacity: inside(k) ? 1 : 0.5 }}>
                    {mine.slice(0, 2).map((e) => <Row key={e.key} gap={4}><View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: dotOf(e) }} /><T kind="small" numberOfLines={1} style={{ flex: 1, fontSize: 10.5, lineHeight: 14 }}>{shownTitle(e, hidden)}</T></Row>)}
                    {mine.length > 2 && <T kind="small" style={{ fontSize: 10.5, lineHeight: 14 }}>{mine.length - 2} more</T>}
                  </View> : <Row gap={3} style={{ justifyContent: 'center', marginTop: 7, opacity: inside(k) ? 1 : 0.5 }}>{dots.map((c) => <View key={c} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c }} />)}</Row>}
                </Press>
              );
            })}
          </View>
        ))}
      </View>
    </>} b={<>
      <Heading action="+ Add" onAction={() => openEntry({ date: day, type: 'event' })}>{`${weekdayName(d)} ${d.getDate()} ${monthName(d.getMonth())}`}</Heading>
      {list.length === 0 ? <T kind="small">Nothing on this day.</T> : list.map((e, i) => <EntryRow key={e.key} e={e} first={i === 0} />)}
    </>} />
  );
}
