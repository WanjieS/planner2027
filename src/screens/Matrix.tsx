import { type ComponentType, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useData, useSettings } from '../data/store';
import { inPeriod, periodSubtitle, periodTitle, type Timeframe, TIMEFRAME_LABEL, TIMEFRAMES } from '../lib/time';
import { Academics } from '../pillars/Academics';
import { Career } from '../pillars/Career';
import { Ceo } from '../pillars/Ceo';
import { Cover } from '../pillars/Cover';
import { Money, PasteSheet } from '../pillars/Money';
import { Social } from '../pillars/Social';
import { Wellness } from '../pillars/Wellness';
import { Cut, fitSize, Press, Row, T, TextButton, useSpringTo } from '../ui/kit';
import { type PageProps, type PillarId, PILLARS, stepPeriod, toPillar, toTimeframe, toToday, useNav, useNow } from '../ui/nav';
import { PageStage } from '../ui/PageStage';
import { Desk } from '../ui/Desk';
import { Sheet } from '../ui/Sheet';
import { Sticker } from '../ui/stickers';
import { C } from '../ui/theme';
import { useMoney } from '../ui/useMoney';
import { Settings } from './Settings';
import { Setup } from './Welcome';

const PAGES: Record<PillarId, ComponentType<PageProps>> = { cover: Cover, money: Money, ceo: Ceo, career: Career, academics: Academics, social: Social, wellness: Wellness };
const RAIL = 48;

/** The planner: timeframe tabs along the top edge, pillar tabs down the side, one page at each crossing. */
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
  const Page = PAGES[pillar];
  const info = PILLARS.find((p) => p.id === pillar)!;

  useEffect(() => {
    // Android's back button returns to the cover before it leaves the app.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (useNav.getState().pillar === 'cover') return false;
      toPillar('cover');
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <Desk>
      <View style={{ flex: 1, paddingTop: insets.top + 6, width: '100%', maxWidth: 900, alignSelf: 'center' }}>
        <Row between style={{ paddingLeft: 16, paddingRight: 8, height: 50 }}>
          <Row gap={8} style={{ alignItems: 'baseline' }}><T kind="display" color={C.pastel} style={{ fontSize: 27, lineHeight: 34 }}>Bloom</T><T kind="hand" color={C.butter}>2027</T></Row>
          <Row gap={2}>
            <Press onPress={money.toggle} label={s.hideMoney ? 'Show my money' : 'Hide my money'} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}><Eye shut={s.hideMoney} /></Press>
            <Press onPress={() => setSettings(true)} label="Settings" style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}><Sticker name="button" size={42} /></Press>
          </Row>
        </Row>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', paddingLeft: 12, paddingRight: RAIL + 6, gap: 3, height: 44 }}>
          {TIMEFRAMES.map((tf) => <TimeTab key={tf} tf={tf} on={tf === period.tf} />)}
        </View>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1, marginLeft: 8, zIndex: 1 }}>
            <PageStage pageKey={`${pillar}/${period.tf}/${period.key}`} move={move}>
              <Row between gap={4}>
                <Arrow dir={-1} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <T kind="display" center adjustsFontSizeToFit numberOfLines={1} accessibilityRole="header" style={fitSize(periodTitle(period, now), 32, 10)}>{periodTitle(period, now)}</T>
                  <T kind="small" center>{periodSubtitle(period, now)}</T>
                </View>
                <Arrow dir={1} />
              </Row>
              {!inPeriod(period, now) && <View style={{ alignItems: 'center' }}><TextButton title="Back to now" onPress={toToday} /></View>}
              {saveError && <Cut fill={C.butter} pad={14} style={{ marginTop: 8 }}><T kind="strong">{saveError}</T><TextButton title="OK" onPress={() => useData.setState({ saveError: null })} /></Cut>}
              {pillar !== 'cover' ? <Banner title={info.name} color={info.color} /> : <View style={{ height: 14 }} />}
              <Page period={period} now={now} />
            </PageStage>
          </View>
          <View accessibilityRole="tablist" style={{ width: RAIL, paddingTop: 10, paddingBottom: insets.bottom + 10, gap: 4 }}>
            {PILLARS.map((p) => <PillarTab key={p.id} id={p.id} on={p.id === pillar} />)}
          </View>
        </View>
      </View>
      <Settings open={settingsOpen} onClose={() => setSettings(false)} />
      <PasteSheet key={pasted ?? 'none'} open={pasted !== null && !fresh} initial={pasted ?? ''} onClose={onPasteDone} />
      <Sheet open={fresh && !skipped} title="Welcome in" onClose={() => setSkipped(true)}><Setup onDone={() => setSkipped(true)} /></Sheet>
    </Desk>
  );
}

function TimeTab({ tf, on }: { tf: Timeframe; on: boolean }) {
  const v = useSpringTo(on ? 1 : 0);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - v.value) * 7 }] }));
  return (
    <Animated.View style={[{ flexGrow: tf === 'biweekly' ? 1.5 : 1, flexBasis: 0 }, a]}>
      <Press onPress={() => toTimeframe(tf)} accessibilityRole="tab" accessibilityState={{ selected: on }} label={TIMEFRAME_LABEL[tf]} squish={0.97} style={{ height: 56, borderTopLeftRadius: 12, borderTopRightRadius: 12, backgroundColor: on ? C.linen : C.cherry, alignItems: 'center', paddingTop: 11 }}>
        <T kind="strong" numberOfLines={1} maxFontSizeMultiplier={1.1} color={C.burgundy} style={{ fontSize: 13.5 }}>{TIMEFRAME_LABEL[tf]}</T>
      </Press>
    </Animated.View>
  );
}

function PillarTab({ id, on }: { id: PillarId; on: boolean }) {
  const p = PILLARS.find((x) => x.id === id)!;
  const v = useSpringTo(on ? 1 : 0);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - v.value) * -7 }] }));
  const s = useAnimatedStyle(() => ({ transform: [{ scale: 1 + v.value * 0.16 }, { rotate: `${v.value * -8}deg` }] }));
  return (
    <Animated.View style={[{ flex: 1, maxHeight: 92 }, a]}>
      <Press onPress={() => toPillar(id)} accessibilityRole="tab" accessibilityState={{ selected: on }} label={p.name} hitSlop={2} squish={0.97} style={{ flex: 1, marginLeft: -4, paddingLeft: 4, backgroundColor: p.color, borderTopRightRadius: 14, borderBottomRightRadius: 14, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={s}><Sticker name={p.sticker} size={34} die={on} /></Animated.View>
        <T kind="small" numberOfLines={1} maxFontSizeMultiplier={1} color={C.burgundy} style={{ fontSize: 11, lineHeight: 14 }}>{p.short}</T>
      </Press>
    </Animated.View>
  );
}

const Arrow = ({ dir }: { dir: 1 | -1 }) => (
  <Press quiet onPress={() => stepPeriod(dir)} label={dir > 0 ? 'Next' : 'Previous'} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={26} height={26} viewBox="0 0 26 26"><Path d={dir > 0 ? 'M4 14Q12 11 21 13M14 6Q17 11 21 13Q17 16 15 21' : 'M22 14Q14 11 5 13M12 6Q9 11 5 13Q9 16 11 21'} stroke={C.rouge} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
  </Press>
);

/** The pillar's name on a folded ribbon. */
function Banner({ title, color }: { title: string; color: string }) {
  return (
    <View style={{ marginTop: 12, marginBottom: 8, alignItems: 'center' }}>
      <View style={{ height: 40, paddingHorizontal: 34, justifyContent: 'center' }}>
        <Svg width="100%" height={48} viewBox="0 0 260 48" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, right: 0, top: 0 }} pointerEvents="none">
          <Path d="M0 12H30V48H0L12 30ZM260 12H230V48H260L248 30Z" fill={C.burgundy} fillOpacity={0.75} />
          <Path d="M16 40H30V48ZM244 40H230V48Z" fill={C.ink} />
          <Path d="M16 2Q130 -4 244 2V40Q130 34 16 40Z" fill={color} stroke={C.burgundy} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </Svg>
        <T kind="title" center numberOfLines={1} style={{ fontSize: 18, lineHeight: 24 }}>{title}</T>
      </View>
    </View>
  );
}

const Eye = ({ shut }: { shut: boolean }) => (
  <Svg width={32} height={28} viewBox="0 0 32 28">
    {shut ? <Path d="M4 11Q16 23 28 11M8 16L5 20M16 18V23M24 16L27 20" stroke={C.pastel} strokeWidth={3} fill="none" strokeLinecap="round" /> : (
      <><Path d="M3 14Q16 0 29 14Q16 28 3 14Z" fill={C.cream} stroke={C.pastel} strokeWidth={2.4} strokeLinejoin="round" /><Path d="M16 9.5A4.5 4.5 0 1 1 15.9 9.5Z" fill={C.burgundy} /></>
    )}
  </Svg>
);
