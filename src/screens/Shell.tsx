import { type ComponentType, useEffect, useState } from 'react';
import { BackHandler, Image, type LayoutChangeEvent, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData, useSettings } from '../data/store';
import { dayKey, inPeriod, periodSubtitle, periodTitle, type Timeframe, TIMEFRAME_LABEL, TIMEFRAMES } from '../lib/time';
import { Academics } from '../pillars/Academics';
import { BecauseSheCan } from '../pillars/BecauseSheCan';
import { Career } from '../pillars/Career';
import { Ceo } from '../pillars/Ceo';
import { Opportunities } from '../pillars/Opportunities';
import { Home } from '../pillars/Home';
import { Money, PasteSheet } from '../pillars/Money';
import { Social } from '../pillars/Social';
import { Today } from '../pillars/Today';
import { Wellness } from '../pillars/Wellness';
import { openEntry } from '../ui/entryStore';
import { Flight, printSize, RIBBON } from '../ui/Flight';
import { Icon, type IconName } from '../ui/Icon';
import { Card, IconButton, Masthead, Press, Row, T, TextButton, useEaseTo } from '../ui/kit';
import { folder, type FolderId, go, isFolder, type PageProps, type Route, stepPeriod, toTimeframe, toToday, useNav, useNow } from '../ui/nav';
import { EDGE, PAGE_WIDTH, RAIL, useLayout } from '../ui/layout';
import { Page } from '../ui/Page';
import { PRINT } from '../ui/prints';
import { Sheet } from '../ui/Sheet';
import { C, GUTTER } from '../ui/theme';
import { useMoney } from '../ui/useMoney';
import { Calendar } from './Calendar';
import { QuickEntry } from './QuickEntry';
import { SettingsPage } from './Settings';
import { Setup } from './Setup';

const ROOMS: Record<FolderId, ComponentType<PageProps>> = { today: Today, money: Money, ceo: Ceo, career: Career, academics: Academics, social: Social, wellness: Wellness, bsc: BecauseSheCan, opps: Opportunities };

export function Shell({ pasted, onPasteDone }: { pasted: string | null; onPasteDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { route, move } = useNav();
  const now = useNow();
  const { tablet } = useLayout();
  const saveError = useData((x) => x.saveError);
  const fresh = !useData((x) => x.data.settings.settings);
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    // Android's back button returns to the Home Hub before it leaves the app.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (useNav.getState().route === 'home') return false;
      go('home');
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={{ flex: 1, flexDirection: tablet ? 'row' : 'column', paddingRight: tablet ? EDGE : 0, backgroundColor: tablet ? C.desk : C.canvas }}>
      {tablet && <Rail route={route} />}
      <View style={[{ flex: 1, minWidth: 0, width: '100%', backgroundColor: C.canvas }, tablet ? { maxWidth: PAGE_WIDTH, marginTop: insets.top + EDGE, marginBottom: insets.bottom + EDGE, marginLeft: 'auto', marginRight: 'auto', borderRadius: 30, overflow: 'hidden' } : { paddingTop: insets.top }]}>
        {saveError && <Card style={{ margin: GUTTER }}><T kind="strong">{saveError}</T><TextButton title="OK" onPress={() => useData.setState({ saveError: null })} /></Card>}
        {isFolder(route) ? <Workspace key={route} id={route} now={now} /> : (
          <Page key={route} move={move}>{route === 'home' ? <Home now={now} /> : route === 'calendar' ? <Calendar now={now} /> : <SettingsPage />}</Page>
        )}
        {!tablet && <Bar route={route} bottom={insets.bottom} />}
      </View>
      <Flight top={insets.top} />
      <QuickEntry />
      <PasteSheet key={pasted ?? 'none'} open={pasted !== null && !fresh} initial={pasted ?? ''} onClose={onPasteDone} />
      <Sheet open={fresh && !skipped} title="Set up your planner" onClose={() => setSkipped(true)}><Setup onDone={() => setSkipped(true)} /></Sheet>
    </View>
  );
}

/** Inside one folder: its print along the top, then how much time you are looking at. */
function Workspace({ id, now }: { id: FolderId; now: Date }) {
  const { period, move, spot, flight } = useNav();
  const still = useReducedMotion();
  const landing = flight?.way === 'open' && !still;
  const s = useSettings();
  const money = useMoney();
  const Room = ROOMS[id];
  const { page, tablet } = useLayout();
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: RIBBON, overflow: 'hidden', opacity: landing ? 0 : 1 }}><Image source={PRINT[id].ribbon} accessibilityIgnoresInvertColors style={printSize(page)} resizeMode="cover" /></View>
      <Row between gap={4} style={{ paddingLeft: 10, paddingRight: 10, paddingTop: 8 }}>
        <IconButton name="arrow-left" label="Back to Home Hub" onPress={() => go('home')} />
        <View style={{ flex: 1 }}><Masthead center lead={folder(id).lead} script={folder(id).script} size={tablet ? 52 : 34} room={page - 130} /></View>
        <IconButton name={s.hideMoney ? 'eye-off' : 'eye'} label={s.hideMoney ? 'Turn privacy masking off' : 'Turn privacy masking on'} onPress={money.toggle} />
      </Row>
      <View style={tablet && { width: 460, maxWidth: '100%', alignSelf: 'center' }}><Timeframes value={period.tf} /></View>
      {/* The week board scrolls sideways itself, so there the page must not. */}
      <Page key={`${period.tf}/${period.key}`} move={move} late={!!spot && move === 'fade'} swipe={!(id === 'today' && period.tf !== 'daily')}>
        <Row between gap={2} style={{ paddingTop: 14, marginRight: -12 }}>
          <View style={{ flex: 1 }}>
            <T kind="strong">{periodTitle(period, now)}</T>
            <T kind="small">{periodSubtitle(period, now)}</T>
          </View>
          {!inPeriod(period, now) && <View style={{ marginRight: 6 }}><TextButton title="Now" onPress={toToday} /></View>}
          <IconButton name="chevron-left" label="Previous" onPress={() => stepPeriod(-1)} />
          <IconButton name="chevron-right" label="Next" onPress={() => stepPeriod(1)} />
        </Row>
        <Room period={period} now={now} />
      </Page>
    </View>
  );
}

/** Day to Year, with one fine line that slides between them. */
function Timeframes({ value }: { value: Timeframe }) {
  const [at, setAt] = useState<Partial<Record<Timeframe, { x: number; w: number }>>>({});
  const spot = at[value];
  const x = useEaseTo(spot?.x ?? 0);
  const w = useEaseTo(spot?.w ?? 0);
  const marker = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], width: w.value }));
  const measure = (tf: Timeframe) => (e: LayoutChangeEvent) => {
    const { x: left, width } = e.nativeEvent.layout;
    setAt((a) => (a[tf]?.x === left && a[tf]?.w === width ? a : { ...a, [tf]: { x: left, w: width } }));
  };
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: GUTTER, borderBottomWidth: 1, borderColor: C.line }}>
      {TIMEFRAMES.map((tf) => (
        <View key={tf} onLayout={measure(tf)}>
          <Press onPress={() => toTimeframe(tf)} accessibilityRole="tab" accessibilityState={{ selected: tf === value }} label={TIMEFRAME_LABEL[tf]} hitSlop={6} style={{ height: 44, justifyContent: 'center', paddingHorizontal: 2 }}>
            <T kind="micro" numberOfLines={1} maxFontSizeMultiplier={1.1} color={tf === value ? C.red : C.soft}>{TIMEFRAME_LABEL[tf]}</T>
          </Press>
        </View>
      ))}
      <Animated.View style={[{ position: 'absolute', bottom: -1, left: 0, height: 2, backgroundColor: C.red }, marker]} />
    </View>
  );
}

const TABS: { route: Route; name: string; icon: IconName }[] = [
  { route: 'home', name: 'Home', icon: 'house' }, { route: 'today', name: 'Today', icon: 'sun' }, { route: 'calendar', name: 'Calendar', icon: 'calendar-days' }, { route: 'settings', name: 'Settings', icon: 'settings' },
];

/** Every other folder belongs to the Home Hub. */
const tabOf = (route: Route): Route => (isFolder(route) && route !== 'today' ? 'home' : route);

function quickEntry() {
  const { route: r, period } = useNav.getState();
  const day = r !== 'today' || inPeriod(period, new Date()) ? new Date() : period.start;
  openEntry({ date: dayKey(day), pillars: isFolder(r) && r !== 'today' ? [r] : [] });
}

const QuickAdd = ({ style }: { style?: ViewStyle }) => (
  <Press onPress={quickEntry} label="Quick entry" style={[{ width: 50, height: 50, borderRadius: 25, backgroundColor: C.ivory, alignItems: 'center', justifyContent: 'center' }, style]}><Icon name="plus" size={22} color={C.wine} weight={1.8} /></Press>
);

/** On a tablet the same tabs run down the left side, where a thumb rests. */
function Rail({ route }: { route: Route }) {
  const insets = useSafeAreaInsets();
  const { short } = useLayout();
  return (
    <View accessibilityRole="tablist" style={{ width: RAIL - EDGE * 2, marginHorizontal: EDGE, marginTop: insets.top + EDGE, marginBottom: insets.bottom + EDGE, borderRadius: 30, alignItems: 'center', backgroundColor: C.wine, paddingTop: short ? 10 : 18, paddingBottom: 10, gap: short ? 2 : 14 }}>
      <QuickAdd style={{ marginBottom: short ? 4 : 14 }} />
      {TABS.map((t) => <View key={t.route} style={{ width: 76, height: 58, justifyContent: 'center' }}><Tab {...t} fill={false} on={t.route === tabOf(route)} /></View>)}
    </View>
  );
}

function Bar({ route, bottom }: { route: Route; bottom: number }) {
  const on = tabOf(route);
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.wine, borderRadius: 34, marginHorizontal: 12, marginTop: 6, marginBottom: Math.max(10, bottom), paddingHorizontal: 10, paddingVertical: 8 }}>
      {TABS.slice(0, 2).map((t) => <Tab key={t.route} {...t} on={t.route === on} />)}
      <QuickAdd style={{ marginHorizontal: 10 }} />
      {TABS.slice(2).map((t) => <Tab key={t.route} {...t} on={t.route === on} />)}
    </View>
  );
}

function Tab({ route, name, icon, on, fill = true }: { route: Route; name: string; icon: IconName; on: boolean; fill?: boolean }) {
  const v = useEaseTo(on ? 1 : 0);
  const dot = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scaleX: v.value }] }));
  return (
    <Press onPress={() => go(route)} accessibilityRole="tab" accessibilityState={{ selected: on }} label={name} hitSlop={0} style={{ flex: fill ? 1 : undefined, height: 50, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      <Icon name={icon} size={20} color={on ? C.ivory : C.tan} weight={on ? 1.9 : 1.5} />
      <T kind="small" numberOfLines={1} maxFontSizeMultiplier={1} color={on ? C.ivory : C.tan} style={{ fontSize: 11, lineHeight: 14 }}>{name}</T>
      <Animated.View style={[{ position: 'absolute', bottom: -1, width: 16, height: 2, borderRadius: 1, backgroundColor: C.ivory }, dot]} />
    </Press>
  );
}
