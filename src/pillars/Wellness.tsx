import { useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { blankDay, syncHealth, wellnessOn } from '../data/actions';
import { save, saveSettings, useAll, useSettings } from '../data/store';
import type { WellnessDay } from '../data/types';
import { bucketsOf, clock, dayKey, daysIn, fromDayKey, inPeriod, stampFor } from '../lib/time';
import { cue } from '../platform/feedback';
import { health } from '../platform/health';
import { Bars } from '../ui/Bars';
import { celebrate } from '../ui/Celebrate';
import { Bloom, Cut, Heading, Meter, Press, Ribbon, Row, T, TextButton, useSpringTo } from '../ui/kit';
import type { PageProps } from '../ui/nav';
import { Sticker } from '../ui/stickers';
import { C } from '../ui/theme';

export const Wellness = (p: PageProps) => (p.period.tf === 'daily' ? <Day {...p} /> : <Span {...p} />);

const thousands = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function Day({ period, now }: PageProps) {
  const s = useSettings();
  const w = useAll('wellness').find((x) => x.id === period.key) ?? blankDay(period.key);
  // Read the latest saved copy, so fast taps add up instead of overwriting each other.
  const set = (f: (d: WellnessDay) => Partial<WellnessDay>) => {
    const d = wellnessOn(period.key);
    void save('wellness', { ...d, ...f(d) });
  };
  const at = stampFor(period, now);
  const future = +period.start > +now;
  if (future) return <T kind="hand" center style={{ marginTop: 40 }}>This day has not bloomed yet.</T>;
  const drink = (ml: number) => {
    const before = wellnessOn(period.key).waterMl;
    set((d) => ({ waterMl: Math.max(0, d.waterMl + ml) }));
    if (before < s.waterTarget && before + ml >= s.waterTarget) celebrate('flower', 'In full bloom!');
    else cue('tap');
  };
  return (
    <View>
      <View style={{ alignItems: 'center', marginTop: 4 }}>
        <WaterFlower share={w.waterMl / s.waterTarget} />
        <T kind="display" style={{ marginTop: 4 }}>{thousands(w.waterMl)} ml</T>
        <T kind="small">{w.waterMl >= s.waterTarget ? 'Your flower is in full bloom.' : `${thousands(s.waterTarget - w.waterMl)} ml until it blooms`}</T>
      </View>
      <Row style={{ marginTop: 10 }}>
        <Ribbon small title="+250 ml" onPress={() => drink(250)} style={{ flex: 1 }} />
        <Ribbon small title="+500 ml" color={C.pastel} onPress={() => drink(500)} style={{ flex: 1 }} />
      </Row>
      {w.waterMl > 0 && <View style={{ alignItems: 'center' }}><TextButton title="Take back 250 ml" onPress={() => set((d) => ({ waterMl: Math.max(0, d.waterMl - 250) }))} /></View>}

      <Heading>Square meals</Heading>
      <Row gap={14}>
        {[0, 1, 2].map((i) => {
          const on = w.meals.length > i;
          return (
            <Press key={i} quiet label={on ? `Meal ${i + 1}, eaten at ${clock(w.meals[i]!)}. Undo` : `Log meal ${i + 1}`} onPress={() => {
              if (on) return set((d) => ({ meals: d.meals.filter((_, k) => k !== i) }));
              set((d) => ({ meals: [...d.meals, at] }));
              if (w.meals.length === 1) celebrate('plate', 'Two square meals. Well fed!');
              else cue('done');
            }} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ opacity: on ? 1 : 0.35 }}><Sticker name="plate" size={74} die={on} /></View>
              <T kind="small" center>{on ? clock(w.meals[i]!) : i < 2 ? 'Tap when eaten' : 'Bonus'}</T>
            </Press>
          );
        })}
      </Row>

      <Heading>Vitamins</Heading>
      <Cut seed={7} pad={12}>
        {s.vitamins.length === 0 && <T kind="small">Add the ones you take in Settings.</T>}
        {s.vitamins.map((v) => {
          const t = w.vitamins[v];
          return (
            <Press key={v} quiet squish={0.98} accessibilityRole="checkbox" accessibilityState={{ checked: !!t }} label={v} onPress={() => {
              set((d) => {
                const { [v]: had, ...rest } = d.vitamins;
                return { vitamins: had ? rest : { ...rest, [v]: at } };
              });
              if (!t) cue('done');
            }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 }}>
              <Bloom on={!!t} />
              <T kind="strong" style={{ flex: 1 }}>{v}</T>
              <T kind="small">{t ? `taken ${clock(t)}` : 'not yet'}</T>
            </Press>
          );
        })}
      </Cut>

      <Heading>Little treats</Heading>
      <Row between>
        <Row gap={10} style={{ flex: 1 }}>
          <Sticker name="candy" size={62} tilt={-8} />
          <View style={{ flex: 1 }}><T kind="title">{w.treats}</T><T kind="small">{w.treats === 0 ? 'None so far. Either way is fine.' : 'Just counting, never judging.'}</T></View>
        </Row>
        {w.treats > 0 && <TextButton title="Undo" onPress={() => set((d) => ({ treats: Math.max(0, d.treats - 1) }))} />}
        <Ribbon small color={C.pastel} title="Had one" onPress={() => set((d) => ({ treats: d.treats + 1 }))} />
      </Row>

      <Heading>Steps</Heading>
      <Steps day={w} />
    </View>
  );
}

function Steps({ day }: { day: WellnessDay }) {
  const s = useSettings();
  const [problem, setProblem] = useState<string | null>(null);
  const connect = async () => {
    setProblem(null);
    try {
      if (!(await health.available())) return setProblem(`${health.source === 'your phone' ? 'Step counting works in the phone app.' : `${health.source} is not available on this phone.`}`);
      if (!(await health.connect())) return setProblem(`BLOOM was not allowed to read steps. You can change that in ${health.source}.`);
      await saveSettings({ healthSync: true });
      await syncHealth();
    } catch {
      setProblem(`${health.source} could not be read just now.`);
    }
  };
  return (
    <Cut fill={C.sage} seed={9}>
      <Row gap={12}>
        <Sticker name="shoe" size={76} tilt={-8} />
        <View style={{ flex: 1 }}>
          <T kind="display">{day.steps === undefined ? '-' : thousands(day.steps)}</T>
          <T kind="small" color={C.burgundy}>of {thousands(s.stepTarget)} steps{day.calories ? `, ${thousands(day.calories)} active kcal` : ''}</T>
        </View>
      </Row>
      <View style={{ marginTop: 10 }}><Meter label="Steps" value={day.steps ?? 0} max={s.stepTarget} color={C.butter} /></View>
      {!s.healthSync && <Ribbon small color={C.cream} title={`Connect ${health.source}`} onPress={() => void connect()} style={{ marginTop: 12 }} />}
      {problem && <T kind="small" color={C.ink} style={{ marginTop: 8 }}>{problem}</T>}
    </Cut>
  );
}

const PETALS = 8;
const PETAL = 'M0 -16C-26 -34 -24 -76 0 -84C24 -76 26 -34 0 -16Z';

/** Eight petals fill in turn as the day's water adds up. */
function WaterFlower({ share }: { share: number }) {
  const v = Math.max(0, Math.min(1, share)) * PETALS;
  return (
    <View accessible accessibilityLabel={`Water flower, ${Math.floor(v)} of ${PETALS} petals open`} style={{ width: 210, height: 210, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: PETALS }, (_, i) => <Petal key={i} i={i} open={Math.max(0, Math.min(1, v - i))} />)}
      <Svg width={70} height={70} viewBox="-35 -35 70 70" style={{ position: 'absolute' }}>
        <Path d="M0 -26A26 26 0 1 1 -0.1 -26Z" fill={C.butter} stroke={C.ink} strokeWidth={2.6} />
        <Path d="M-9 -5A2.6 2.6 0 1 1 -9.1 -5ZM9 -5A2.6 2.6 0 1 1 8.9 -5Z" fill={C.ink} />
        <Path d={share >= 1 ? 'M-8 5Q0 16 8 5Z' : 'M-6 7Q0 12 6 7'} fill={share >= 1 ? C.rouge : 'none'} stroke={C.ink} strokeWidth={2.4} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function Petal({ i, open }: { i: number; open: number }) {
  const v = useSpringTo(open);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: v.value }] }));
  const turn = { transform: [{ rotate: `${(i * 360) / PETALS}deg` }] };
  return (
    <View style={[{ position: 'absolute', width: 200, height: 200 }, turn]}>
      <Svg width={200} height={200} viewBox="-100 -100 200 200" style={{ position: 'absolute' }}><Path d={PETAL} fill="#fff" stroke={C.cherry} strokeWidth={2} strokeDasharray="5 4" /></Svg>
      <Animated.View style={a}><Svg width={200} height={200} viewBox="-100 -100 200 200"><Path d={PETAL} fill={i % 2 ? C.cherry : C.candy} stroke={C.ink} strokeWidth={2.4} /><Path d="M0 -34V-62" stroke="#fff" strokeOpacity={0.7} strokeWidth={4} strokeLinecap="round" /></Svg></Animated.View>
    </View>
  );
}

function Span({ period, now }: PageProps) {
  const s = useSettings();
  const all = useAll('wellness');
  const days = all.filter((d) => inPeriod(period, fromDayKey(d.id)));
  const byId = new Map(days.map((d) => [d.id, d]));
  // Averages cover days that have already happened, so an unfinished month is not dragged down.
  const past = daysIn(period).filter((d) => +d <= +now).map((d) => byId.get(dayKey(d)));
  const n = Math.max(1, past.length);
  const per = (f: (d: WellnessDay) => number) => past.reduce((a, d) => a + (d ? f(d) : 0), 0) / n;
  const count = (f: (d: WellnessDay) => boolean) => past.filter((d) => d && f(d)).length;
  const buckets = bucketsOf(period);
  const chart = (f: (d: WellnessDay) => number) => buckets.map((b) => {
    const inside = daysIn({ tf: 'daily', key: '', start: b.start, end: b.end }).filter((d) => +d <= +now);
    return { label: b.label, long: b.long, values: [inside.length ? inside.reduce((a, d) => a + f(byId.get(dayKey(d)) ?? blankDay('')), 0) / inside.length : 0] };
  });
  const by = period.tf === 'monthly' || period.tf === 'yearly' ? 'Daily average. ' : '';
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, marginTop: 8 }}>
        {([
          ['plate', `${count((d) => d.meals.length >= 2)} of ${past.length}`, 'days with two meals'],
          ['bean', `${count((d) => s.vitamins.length > 0 && s.vitamins.every((v) => d.vitamins[v]))} of ${past.length}`, 'days with all vitamins'],
          ['candy', String(past.reduce((a, d) => a + (d?.treats ?? 0), 0)), 'little treats'],
          ['flower', `${count((d) => d.waterMl >= s.waterTarget)} of ${past.length}`, 'days in full bloom'],
        ] as const).map(([sticker, big, small]) => (
          <Row key={small} gap={8} style={{ width: '50%', paddingRight: 6 }}><Sticker name={sticker} size={52} /><View style={{ flex: 1 }}><T kind="title" style={{ fontSize: 18 }}>{big}</T><T kind="small">{small}</T></View></Row>
        ))}
      </View>
      <Heading>Water</Heading>
      <T kind="strong" style={{ marginBottom: 4 }}>{thousands(per((d) => d.waterMl))} ml a day</T>
      <Bars series={[{ name: 'Water', color: C.moneyOut }]} rows={chart((d) => d.waterMl)} format={(x) => `${thousands(x)} ml`} target={{ value: s.waterTarget, label: `${by}Dashed line is ${thousands(s.waterTarget)} ml` }} />
      <Heading>Steps</Heading>
      <T kind="strong" style={{ marginBottom: 4 }}>{thousands(per((d) => d.steps ?? 0))} a day</T>
      <Bars series={[{ name: 'Steps', color: C.moneyIn }]} rows={chart((d) => d.steps ?? 0)} format={(x) => `${thousands(x)} steps`} target={{ value: s.stepTarget, label: `${by}Dashed line is ${thousands(s.stepTarget)}` }} />
    </View>
  );
}

export function useWellGlance({ period }: PageProps) {
  const s = useSettings();
  const days = useAll('wellness').filter((d) => inPeriod(period, fromDayKey(d.id)));
  if (period.tf === 'daily') return { big: `${(days[0]?.waterMl ?? 0) / 1000}L`, small: `of ${s.waterTarget / 1000}L, ${days[0]?.meals.length ?? 0} meals` };
  return { big: String(days.filter((d) => d.waterMl >= s.waterTarget).length), small: 'days in full bloom' };
}
