import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAll, useSettings } from '../data/store';
import { streakOf } from '../lib/streak';
import { inPeriod, TIMEFRAME_LABEL } from '../lib/time';
import { Cut, Press, Row, T, Tape, TextButton } from '../ui/kit';
import { type PageProps, type PillarId, PILLARS, toPillar } from '../ui/nav';
import { Sticker } from '../ui/stickers';
import { C } from '../ui/theme';
import { useMoney } from '../ui/useMoney';
import { useLearnGlance } from './Academics';
import { useCareerGlance } from './Career';
import { viability } from './Ceo';
import { useMoneyGlance } from './Money';
import { useSocialGlance } from './Social';
import { useWellGlance } from './Wellness';

function useCeoGlance() {
  const ideas = useAll('idea');
  const live = ideas.filter((i) => i.launchedAt).length;
  const best = ideas.filter((i) => !i.launchedAt).sort((a, b) => viability(b) - viability(a))[0];
  return { big: String(ideas.length), small: live ? `ideas, ${live} open for business` : best ? `ideas, best is ${viability(best)}%` : 'ideas so far' };
}

const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

/** The envelope on the front of the planner: one stamp per pillar for whichever timeframe is open. */
export function Cover(p: PageProps) {
  const s = useSettings();
  const money = useMoney();
  const notes = useAll('voice');
  const glances: Record<Exclude<PillarId, 'cover'>, { big: string; small: string }> = {
    money: useMoneyGlance(p), ceo: useCeoGlance(), career: useCareerGlance(p), academics: useLearnGlance(p), social: useSocialGlance(p), wellness: useWellGlance(p),
  };
  const streak = streakOf(notes.map((n) => n.at), p.now);
  const today = p.period.tf === 'daily' && inPeriod(p.period, p.now);
  const line = !today ? `Your ${TIMEFRAME_LABEL[p.period.tf].toLowerCase()} at a glance.`
    : p.now.getHours() >= 20 && !streak.doneToday ? 'Time to teach yourself. What did you learn?'
    : streak.doneToday ? "Today's summary is safe in the vault." : 'At 8:00 PM, teach yourself what you learned.';
  return (
    <View>
      <View style={{ marginHorizontal: -4 }}>
        <Svg width="100%" height={96} viewBox="0 0 300 96" preserveAspectRatio="none">
          <Path d="M4 96L138 10Q150 3 162 10L296 96Z" fill={C.burgundy} fillOpacity={0.12} transform="translate(0 3)" />
          <Path d="M4 96L138 10Q150 3 162 10L296 96Z" fill={C.candy} />
          <Path d="M26 92L142 18Q150 13 158 18L274 92" fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={1.6} strokeDasharray="5 4" />
        </Svg>
        <View style={{ position: 'absolute', top: 24, alignSelf: 'center' }}><Sticker name="heart" size={62} tilt={-8} /></View>
        <View style={{ position: 'absolute', top: 50, left: 6 }}><Sticker name="star" size={44} tilt={-14} /></View>
        <View style={{ position: 'absolute', top: 44, right: 4 }}><Sticker name="bow" size={52} tilt={12} /></View>
        <View style={{ backgroundColor: C.pastel, marginTop: -1, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }}>
          <T kind="title" center>{today ? greeting(p.now.getHours()) : 'Hello'}{s.name ? `, ${s.name}` : ''}</T>
          <T kind="hand" center style={{ marginTop: 2 }}>{line}</T>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16, marginTop: 24 }}>
        {PILLARS.filter((x) => x.id !== 'cover').map((x, i) => {
          const g = glances[x.id as Exclude<PillarId, 'cover'>];
          return (
            <Press key={x.id} label={`${x.name}: ${g.big} ${g.small}. Open`} onPress={() => toPillar(x.id)} style={{ width: '48%' }}>
              <Cut edge="stamp" fill={x.color} tilt={[-1.2, 0.9, 1, -0.8, -0.6, 1.3][i]} pad={14} style={{ minHeight: 158 }}>
                {i === 1 && <Tape w={46} color={C.pastel} />}
                <Row between style={{ alignItems: 'flex-start' }}>
                  <T kind="small" color={C.burgundy} style={{ flex: 1 }}>{x.name}</T>
                  <View style={{ marginTop: -6, marginRight: -8 }}><Sticker name={x.sticker} size={56} tilt={i % 2 ? 6 : -6} /></View>
                </Row>
                <View style={{ flex: 1 }} />
                <T kind="display" adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 30 }}>{g.big}</T>
                <T kind="small" color={C.burgundy}>{g.small}</T>
              </Cut>
            </Press>
          );
        })}
      </View>
      <View style={{ alignItems: 'center', marginTop: 16 }}><TextButton title={money.hidden ? 'Show my money' : 'Hide my money'} onPress={money.toggle} /></View>
    </View>
  );
}
