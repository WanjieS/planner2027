import { useState } from 'react';
import { View } from 'react-native';
import { addDays, dayKey, fromDayKey, monthName, startOfWeek, weekdayName } from '../lib/time';
import { IconButton, Press, Row, T } from './kit';
import { C } from './theme';

/** The weeks that cover a month, Monday first. */
export function weeksOf(month: Date): Date[][] {
  const first = startOfWeek(new Date(month.getFullYear(), month.getMonth(), 1));
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const out: Date[][] = [];
  for (let d = first; +d < +next; d = addDays(d, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  return out;
}
export const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** A small month to pick one day from. */
export function DatePick({ value, onPick }: { value: string; onPick: (day: string) => void }) {
  const [month, setMonth] = useState(() => fromDayKey(value));
  const step = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const today = dayKey(new Date());
  return (
    <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 16, backgroundColor: C.card, padding: 10 }}>
      <Row between>
        <IconButton name="chevron-left" label="Previous month" onPress={() => step(-1)} />
        <T kind="title" style={{ fontSize: 19 }}>{monthName(month.getMonth())} {month.getFullYear()}</T>
        <IconButton name="chevron-right" label="Next month" onPress={() => step(1)} />
      </Row>
      <Row gap={0}>{LETTERS.map((l, i) => <T key={i} kind="micro" center style={{ flex: 1 }}>{l}</T>)}</Row>
      {weeksOf(month).map((w) => (
        <Row key={+w[0]!} gap={0}>
          {w.map((d) => {
            const k = dayKey(d);
            const on = k === value;
            const inside = d.getMonth() === month.getMonth();
            return (
              <Press key={k} hitSlop={0} label={`${weekdayName(d)} ${d.getDate()} ${monthName(d.getMonth())}`} accessibilityState={{ selected: on }} onPress={() => onPick(k)} style={{ flex: 1, height: 42, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.obsidian : 'transparent', borderWidth: k === today && !on ? 1 : 0, borderColor: C.champagne }}>
                  <T color={on ? C.ivory : inside ? C.ink : '#B9ADA0'}>{d.getDate()}</T>
                </View>
              </Press>
            );
          })}
        </Row>
      ))}
    </View>
  );
}
