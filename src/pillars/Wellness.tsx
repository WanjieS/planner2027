import { useState } from 'react';
import { View } from 'react-native';
import { blankDay, syncHealth, wellnessOn } from '../data/actions';
import { save, saveSettings, useAll, useSettings } from '../data/store';
import type { WellnessDay } from '../data/types';
import { bucketsOf, clock, dayKey, daysIn, fromDayKey, inPeriod, stampFor } from '../lib/time';
import { cue } from '../platform/feedback';
import { health } from '../platform/health';
import { Bars } from '../ui/Bars';
import { celebrate } from '../ui/Celebrate';
import { Planned } from '../ui/Entries';
import { Button, Card, Check, Empty, Heading, Hero, Meter, Press, Row, Steps, T, TextButton } from '../ui/kit';
import { Split } from '../ui/layout';
import type { PageProps } from '../ui/nav';
import { C } from '../ui/theme';

export const Wellness = (p: PageProps) => <View>{p.period.tf === 'daily' ? <Day {...p} /> : <><Span {...p} /><Planned pillar="wellness" {...p} /></>}</View>;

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
  if (future) return <View style={{ marginTop: 20 }}><Empty title="This day has not started" body="You can log it when it comes." /></View>;
  const drink = (ml: number) => {
    const before = wellnessOn(period.key).waterMl;
    set((d) => ({ waterMl: Math.max(0, d.waterMl + ml) }));
    if (before < s.waterTarget && before + ml >= s.waterTarget) celebrate('Water goal reached');
    else cue('tap');
  };
  return (
    <View>
      <Hero label="Water" value={`${thousands(w.waterMl)} ml`} note={w.waterMl >= s.waterTarget ? 'Goal reached' : `${thousands(s.waterTarget - w.waterMl)} ml to go`}>
        <Steps label="Water" value={(w.waterMl / s.waterTarget) * 8} max={8} />
        <Row>
          <Button icon="plus" title="250 ml" onPress={() => drink(250)} style={{ flex: 1 }} />
          <Button tone="light" icon="plus" title="500 ml" onPress={() => drink(500)} style={{ flex: 1 }} />
          <Button tone="light" icon="undo-2" title="" label="Take back 250 ml" onPress={() => set((d) => ({ waterMl: Math.max(0, d.waterMl - 250) }))} disabled={w.waterMl === 0} />
        </Row>
      </Hero>

      <Split a={<>
      <Heading>Square meals</Heading>
      <Row gap={10}>
        {[0, 1, 2].map((i) => {
          const on = w.meals.length > i;
          return (
            <Press key={i} quiet label={on ? `Meal ${i + 1}, eaten at ${clock(w.meals[i]!)}. Undo` : `Log meal ${i + 1}`} onPress={() => {
              if (on) return set((d) => ({ meals: d.meals.filter((_, k) => k !== i) }));
              set((d) => ({ meals: [...d.meals, at] }));
              if (w.meals.length === 1) celebrate('Two square meals today');
              else cue('done');
            }} style={{ flex: 1, minHeight: 100, padding: 12, borderRadius: 14, justifyContent: 'space-between', backgroundColor: C.card, borderWidth: 1, borderColor: on ? C.champagne : C.line }}>
              <Check on={on} />
              <View><T kind="strong" style={{ fontSize: 15 }}>{i < 2 ? `Meal ${i + 1}` : 'Extra'}</T><T kind="small">{on ? clock(w.meals[i]!) : 'Not yet'}</T></View>
            </Press>
          );
        })}
      </Row>

      <Heading>Vitamins</Heading>
      <View>
        {s.vitamins.length === 0 && <T kind="small">Add the ones you take in Settings.</T>}
        {s.vitamins.map((v, i) => {
          const t = w.vitamins[v];
          return (
            <Press key={v} quiet give={0.99} accessibilityRole="checkbox" accessibilityState={{ checked: !!t }} label={v} onPress={() => {
              set((d) => {
                const { [v]: had, ...rest } = d.vitamins;
                return { vitamins: had ? rest : { ...rest, [v]: at } };
              });
              if (!t) cue('done');
            }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <Check on={!!t} />
              <T kind="strong" style={{ flex: 1 }}>{v}</T>
              <T kind="small">{t ? `Taken ${clock(t)}` : 'Not yet'}</T>
            </Press>
          );
        })}
      </View>

      </>} b={<>
      <Heading>Junk food</Heading>
      <Card>
        <Row gap={12}>
          <View style={{ flex: 1 }}><T kind="title">{w.treats}</T><T kind="small">{w.treats === 1 ? 'snack logged' : 'snacks logged'}</T></View>
          {w.treats > 0 && <TextButton title="Undo" onPress={() => set((d) => ({ treats: Math.max(0, d.treats - 1) }))} />}
          <Button small tone="light" icon="plus" title="Log one" onPress={() => set((d) => ({ treats: d.treats + 1 }))} />
        </Row>
      </Card>

      <Heading>Steps</Heading>
      <StepCount day={w} />
      <Planned pillar="wellness" period={period} now={now} />
      </>} />
    </View>
  );
}

function StepCount({ day }: { day: WellnessDay }) {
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
    <Card style={{ gap: 12 }}>
      <View>
        <T kind="display">{day.steps === undefined ? '–' : thousands(day.steps)}</T>
        <T kind="small">of {thousands(s.stepTarget)} steps{day.calories ? `, ${thousands(day.calories)} active kcal` : ''}</T>
      </View>
      <Meter label="Steps" value={day.steps ?? 0} max={s.stepTarget} />
      {!s.healthSync && <Button small tone="light" title={`Connect ${health.source}`} onPress={() => void connect()} />}
      {problem && <T kind="small" color={C.soft}>{problem}</T>}
    </Card>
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
      <Hero label="Days at your water goal" value={`${count((d) => d.waterMl >= s.waterTarget)} of ${past.length}`} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
        {([
          [`${count((d) => d.meals.length >= 2)}/${past.length}`, 'days with two meals'],
          [`${count((d) => s.vitamins.length > 0 && s.vitamins.every((v) => d.vitamins[v]))}/${past.length}`, 'days with all vitamins'],
          [String(past.reduce((a, d) => a + (d?.treats ?? 0), 0)), 'junk food snacks'],
        ] as const).map(([big, small]) => (
          <Card key={small} pad={12} style={{ flex: 1 }}><T kind="title">{big}</T><T kind="small">{small}</T></Card>
        ))}
      </View>
      <Split a={<>
      <Heading>Water</Heading>
      <T kind="strong" style={{ marginBottom: 4 }}>{thousands(per((d) => d.waterMl))} ml a day</T>
      <Bars series={[{ name: 'Water', color: C.camel }]} rows={chart((d) => d.waterMl)} format={(x) => `${thousands(x)} ml`} target={{ value: s.waterTarget, label: `${by}Dashed line is ${thousands(s.waterTarget)} ml` }} />
      </>} b={<>
      <Heading>Steps</Heading>
      <T kind="strong" style={{ marginBottom: 4 }}>{thousands(per((d) => d.steps ?? 0))} a day</T>
      <Bars series={[{ name: 'Steps', color: C.oxblood }]} rows={chart((d) => d.steps ?? 0)} format={(x) => `${thousands(x)} steps`} target={{ value: s.stepTarget, label: `${by}Dashed line is ${thousands(s.stepTarget)}` }} />
      </>} />
    </View>
  );
}

export function useWellGlance({ period }: PageProps) {
  const s = useSettings();
  const days = useAll('wellness').filter((d) => inPeriod(period, fromDayKey(d.id)));
  if (period.tf === 'daily') return { big: `${(days[0]?.waterMl ?? 0) / 1000}L`, small: `of ${s.waterTarget / 1000}L, ${days[0]?.meals.length ?? 0} ${days[0]?.meals.length === 1 ? 'meal' : 'meals'}` };
  return { big: String(days.filter((d) => d.waterMl >= s.waterTarget).length), small: 'days at your water goal' };
}
