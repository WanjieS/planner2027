import { type ComponentType, useEffect, useState } from 'react';
import { BackHandler, type LayoutChangeEvent, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData, useSettings } from '../data/store';
import { inPeriod, periodSubtitle, periodTitle, type Timeframe, TIMEFRAME_LABEL, TIMEFRAMES } from '../lib/time';
import { Academics } from '../pillars/Academics';
import { Career } from '../pillars/Career';
import { Ceo } from '../pillars/Ceo';
import { Home } from '../pillars/Home';
import { Money, PasteSheet } from '../pillars/Money';
import { Social } from '../pillars/Social';
import { Wellness } from '../pillars/Wellness';
import { Icon } from '../ui/Icon';
import { Card, IconButton, Press, Row, T, TextButton, useSpringTo } from '../ui/kit';
import { type PageProps, type PillarId, PILLARS, stepPeriod, toPillar, toTimeframe, toToday, useNav, useNow } from '../ui/nav';
import { Page } from '../ui/Page';
import { Sheet } from '../ui/Sheet';
import { C, F, GUTTER } from '../ui/theme';
import { useMoney } from '../ui/useMoney';
import { Settings } from './Settings';
import { Setup } from './Setup';

const PAGES: Record<PillarId, ComponentType<PageProps>> = { home: Home, money: Money, ceo: Ceo, career: Career, academics: Academics, social: Social, wellness: Wellness };

/** The planner: how much time you are looking at along the top, which part of life along the bottom. */
export function Matrix({ pasted, onPasteDone }: { pasted: string | null; onPasteDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { pillar, period, move } = useNav();
  const now = useNow();
  const money = useMoney();
  const s = useSettings();
  const saveError = useData((x) => x.saveError);
  const [settingsOpen, setSettings] = useState(false);
  const fresh = !useData((x) => x.data.settings.settings);
  const [skipped, setSkipped] = useState(false);
  const Content = PAGES[pillar];
  const info = PILLARS.find((p) => p.id === pillar)!;

  useEffect(() => {
    // Android's back button returns to Home before it leaves the app.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (useNav.getState().pillar === 'home') return false;
      toPillar('home');
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: C.pastel }}>
      <View style={{ flex: 1, paddingTop: insets.top + 4, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <Row between style={{ paddingLeft: GUTTER, paddingRight: 10, height: 52 }}>
          <T kind="title" accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ flex: 1, fontSize: 22, lineHeight: 28 }}>{info.name}</T>
          <Row gap={0}>
            <IconButton name={s.hideMoney ? 'eye-off' : 'eye'} label={s.hideMoney ? 'Show my money' : 'Hide my money'} onPress={money.toggle} />
            <IconButton name="settings" label="Settings" onPress={() => setSettings(true)} />
          </Row>
        </Row>
        <Timeframes value={period.tf} />
        <Page key={`${pillar}/${period.tf}/${period.key}`} move={move}>
          <Row between gap={4} style={{ backgroundColor: C.pastel, marginHorizontal: -GUTTER, paddingLeft: GUTTER, paddingRight: 10, paddingTop: 14 }}>
            <View style={{ flex: 1 }}>
              <T kind="strong">{periodTitle(period, now)}</T>
              <T kind="small" color={C.burgundy}>{periodSubtitle(period, now)}</T>
            </View>
            {!inPeriod(period, now) && <TextButton title="Now" color={C.burgundy} onPress={toToday} />}
            <IconButton name="chevron-left" label="Previous" onPress={() => stepPeriod(-1)} />
            <IconButton name="chevron-right" label="Next" onPress={() => stepPeriod(1)} />
          </Row>
          {saveError && <Card fill={C.white} style={{ marginTop: 8 }}><T kind="strong">{saveError}</T><TextButton title="OK" onPress={() => useData.setState({ saveError: null })} /></Card>}
          <Content period={period} now={now} />
        </Page>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderColor: C.line, paddingHorizontal: 4, paddingTop: 6, paddingBottom: Math.max(6, insets.bottom) }}>
          {PILLARS.map((p) => <Tab key={p.id} pillar={p} on={p.id === pillar} />)}
        </View>
      </View>
      <Settings open={settingsOpen} onClose={() => setSettings(false)} />
      <PasteSheet key={pasted ?? 'none'} open={pasted !== null && !fresh} initial={pasted ?? ''} onClose={onPasteDone} />
      <Sheet open={fresh && !skipped} title="Set up your planner" onClose={() => setSkipped(true)}><Setup onDone={() => setSkipped(true)} /></Sheet>
    </View>
  );
}

/** Day to Year, with one marker that slides between them. */
function Timeframes({ value }: { value: Timeframe }) {
  const [at, setAt] = useState<Partial<Record<Timeframe, { x: number; w: number }>>>({});
  const spot = at[value];
  const x = useSpringTo(spot?.x ?? 0);
  const w = useSpringTo(spot?.w ?? 0);
  const marker = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], width: w.value }));
  const measure = (tf: Timeframe) => (e: LayoutChangeEvent) => {
    const { x: left, width } = e.nativeEvent.layout;
    setAt((a) => (a[tf]?.x === left && a[tf]?.w === width ? a : { ...a, [tf]: { x: left, w: width } }));
  };
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', marginHorizontal: GUTTER, height: 44, borderRadius: 12, backgroundColor: C.cherry }}>
      <Animated.View style={[{ position: 'absolute', top: 4, bottom: 4, left: 0, borderRadius: 9, backgroundColor: C.white }, marker]} />
      {TIMEFRAMES.map((tf) => (
        <View key={tf} onLayout={measure(tf)} style={{ flexGrow: tf === 'biweekly' ? 1.45 : 1, flexBasis: 0, marginHorizontal: 4 }}>
          <Press onPress={() => toTimeframe(tf)} accessibilityRole="tab" accessibilityState={{ selected: tf === value }} label={TIMEFRAME_LABEL[tf]} hitSlop={0} style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <T kind="small" numberOfLines={1} maxFontSizeMultiplier={1.1} color={C.ink} style={{ fontFamily: tf === value ? F.bold : F.medium }}>{TIMEFRAME_LABEL[tf]}</T>
          </Press>
        </View>
      ))}
    </View>
  );
}

function Tab({ pillar: p, on }: { pillar: (typeof PILLARS)[number]; on: boolean }) {
  const v = useSpringTo(on ? 1 : 0);
  const pill = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value), transform: [{ scaleX: 0.6 + v.value * 0.4 }] }));
  return (
    <Press onPress={() => toPillar(p.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} label={p.name} hitSlop={0} style={{ flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
      <View style={{ width: 44, height: 28, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 14, backgroundColor: C.candy }, pill]} />
        <View><Icon name={p.icon} size={21} color={on ? C.ink : C.soft} /></View>
      </View>
      <T kind="small" numberOfLines={1} maxFontSizeMultiplier={1} color={on ? C.ink : C.soft} style={{ fontSize: 12, lineHeight: 15, fontFamily: on ? F.bold : F.medium }}>{p.short}</T>
    </Press>
  );
}
