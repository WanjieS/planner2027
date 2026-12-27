import { Platform, View } from 'react-native';
import { useAll, useSettings } from '../data/store';
import { savedSoFar } from '../lib/finance';
import { streakOf } from '../lib/streak';
import { inPeriod, TIMEFRAME_LABEL } from '../lib/time';
import { Icon } from '../ui/Icon';
import { fitSize, Hero, Meter, Press, Row, T } from '../ui/kit';
import { type PageProps, type PillarId, PILLARS, toPillar } from '../ui/nav';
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
  return { big: String(ideas.length), small: live ? `${ideas.length === 1 ? 'idea' : 'ideas'}, ${live} launched` : best ? `ideas, best scores ${viability(best)}%` : 'ideas so far' };
}

const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

/** Savings and money across the top, then one tile for each other pillar, for whichever timeframe is open. */
export function Home(p: PageProps) {
  const s = useSettings();
  const money = useMoney();
  const notes = useAll('voice');
  const saved = savedSoFar(useAll('tx'), s);
  const spent = useMoneyGlance(p);
  const tiles: Record<Exclude<PillarId, 'home' | 'money'>, { big: string; small: string }> = {
    ceo: useCeoGlance(), career: useCareerGlance(p), academics: useLearnGlance(p), social: useSocialGlance(p), wellness: useWellGlance(p),
  };
  const streak = streakOf(notes.map((n) => n.at), p.now);
  const today = p.period.tf === 'daily' && inPeriod(p.period, p.now);
  const line = !today ? 'All six areas in one place.'
    : streak.doneToday ? "Today's learning summary is saved."
    : p.now.getHours() >= 20 ? 'It is after 8:00 PM. Record what you learned today.' : 'Your learning recap is at 8:00 PM.';
  const hello = today ? `${greeting(p.now.getHours())}${s.name ? `, ${s.name}` : ''}` : `Your ${TIMEFRAME_LABEL[p.period.tf].toLowerCase()}`;
  return (
    <View>
      <View style={{ backgroundColor: C.pastel, marginHorizontal: -20, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 24 }}>
        <T kind="display" adjustsFontSizeToFit numberOfLines={1} style={fitSize(hello, 34, 17)}>{hello}</T>
        <T kind="small" color={C.burgundy} style={{ marginTop: 4 }}>{line}</T>
      </View>
      <View style={{ gap: 10, marginTop: 20 }}>
        <Press label={`Financial Liberation: ${spent.big} ${spent.small}, ${money.fmt(saved)} saved. Open`} onPress={() => toPillar('money')} style={{ backgroundColor: C.rouge, borderRadius: 16, padding: 18 }}>
          <Row between><T kind="strong">Financial Liberation</T><Icon name="wallet" /></Row>
          <T kind="hero" adjustsFontSizeToFit numberOfLines={1} style={[fitSize(spent.big, 44, 11), { marginTop: 14 }]}>{spent.big}</T>
          <T kind="small" color={C.ink}>{spent.small}</T>
          <View style={{ marginTop: 18, gap: 8 }}>
            <Meter label="Savings goal" value={saved} max={s.savingsTarget} color={C.ink} track={C.cherry} h={8} />
            <T kind="small" color={C.ink}>{money.fmt(saved)} saved of {money.fmt(s.savingsTarget)}</T>
          </View>
        </Press>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
          {PILLARS.flatMap((x) => (x.id === 'home' || x.id === 'money' ? [] : [x])).map((x) => {
            const g = tiles[x.id];
            const dark = x.id === 'ceo';
            return (
              <Press key={x.id} label={`${x.name}: ${g.big} ${g.small}. Open`} onPress={() => toPillar(x.id)} style={{ width: dark ? '100%' : '48.5%', minHeight: dark ? 0 : 156, padding: 16, borderRadius: 16, backgroundColor: dark ? C.burgundy : C.blush }}>
                <Row between style={{ alignItems: 'flex-start' }}>
                  <T kind="strong" color={dark ? C.white : C.ink} style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>{x.name}</T>
                  <Icon name={x.icon} color={dark ? C.pastel : C.burgundy} />
                </Row>
                <View style={dark ? { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 10 } : { flex: 1, justifyContent: 'flex-end', marginTop: 14 }}>
                  <T kind="display" color={dark ? C.white : C.ink} style={{ fontSize: 34, lineHeight: 40 }}>{g.big}</T>
                  <T kind="small" color={dark ? C.pastel : C.soft}>{g.small}</T>
                </View>
              </Press>
            );
          })}
        </View>
        {Platform.OS === 'web' && <T kind="small" center style={{ marginTop: 8 }}>This browser preview uses sample data and saves nothing.</T>}
      </View>
    </View>
  );
}
