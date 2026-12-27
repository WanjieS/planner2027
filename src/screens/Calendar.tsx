import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSettings } from '../data/store';
import type { Pillar } from '../data/types';
import { monthName } from '../lib/time';
import { Chip, IconButton, Masthead, Row, T, TextButton } from '../ui/kit';
import { useLayout } from '../ui/layout';
import { MonthGrid } from '../ui/MonthGrid';
import { PILLARS } from '../ui/nav';
import { C, GUTTER } from '../ui/theme';

type Filter = Pillar | 'google';

/** Every dated thing in the planner on one grid. Filters can be used alone or together. */
export function Calendar({ now }: { now: Date }) {
  const s = useSettings();
  const { tablet, page } = useLayout();
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [only, setOnly] = useState<Filter[]>([]);
  const step = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const here = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  const flip = (f: Filter) => setOnly((v) => (v.includes(f) ? v.filter((x) => x !== f) : [...v, f]));
  return (
    <View style={{ paddingTop: 26 }}>
      <T kind="micro">Master calendar</T>
      <Row between gap={0} style={{ marginRight: -12, marginTop: 2 }}>
        <View style={{ flex: 1 }}><Masthead lead={monthName(month.getMonth())} script={String(month.getFullYear())} size={tablet ? 68 : 44} room={page - 32 - (here ? 88 : 140)} /></View>
        {!here && <TextButton title="Today" onPress={() => setMonth(new Date(now.getFullYear(), now.getMonth(), 1))} />}
        <IconButton name="chevron-left" label="Previous month" onPress={() => step(-1)} />
        <IconButton name="chevron-right" label="Next month" onPress={() => step(1)} />
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GUTTER, marginTop: 12, marginBottom: 18, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 8 }}>
        <Chip title="All" on={only.length === 0} onPress={() => setOnly([])} />
        {PILLARS.map((p) => <Chip key={p.id} title={p.short} dot={p.color} on={only.includes(p.id)} onPress={() => flip(p.id)} />)}
        {s.calendar.on && <Chip title="Google" dot={C.camel} on={only.includes('google')} onPress={() => flip('google')} />}
      </ScrollView>
      <MonthGrid month={month} now={now} keep={(e) => only.length === 0 || e.pillars.some((x) => only.includes(x)) || (e.from === 'google' && only.includes('google'))} />
    </View>
  );
}
