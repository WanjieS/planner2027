import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { type Period, periodOf, shiftPeriod, type Timeframe, TIMEFRAMES } from '../lib/time';
import type { StickerName } from './stickers';
import { C } from './theme';

/** The vertical axis. The cover is the summary page that sits in front of the six pillars. */
export const PILLARS = [
  { id: 'cover', name: 'My 2027', short: 'Cover', sticker: 'daisy', color: C.cream },
  { id: 'money', name: 'Financial Liberation', short: 'Money', sticker: 'purse', color: C.pastel },
  { id: 'ceo', name: 'CEO Era', short: 'CEO', sticker: 'rocket', color: C.butter },
  { id: 'career', name: 'Career', short: 'Career', sticker: 'case', color: C.cherry },
  { id: 'academics', name: 'Teach Yourself', short: 'Learn', sticker: 'cap', color: C.blush },
  { id: 'social', name: 'Networking & Social', short: 'People', sticker: 'letter', color: C.candy },
  { id: 'wellness', name: 'Personal Wellness', short: 'Well', sticker: 'sprout', color: C.sage },
] as const satisfies readonly { id: string; name: string; short: string; sticker: StickerName; color: string }[];
export type PillarId = (typeof PILLARS)[number]['id'];

export type Move = 'forward' | 'back' | 'down' | 'up' | 'none';
type Nav = { pillar: PillarId; period: Period; move: Move; turn: number };

export const useNav = create<Nav>(() => ({ pillar: 'cover', period: periodOf('daily', new Date()), move: 'none', turn: 0 }));

const go = (next: Partial<Nav>, move: Move) => useNav.setState((s) => ({ ...next, move, turn: s.turn + 1 }));

export function toPillar(pillar: PillarId) {
  const from = PILLARS.findIndex((p) => p.id === useNav.getState().pillar);
  const to = PILLARS.findIndex((p) => p.id === pillar);
  if (from !== to) go({ pillar }, to > from ? 'down' : 'up');
}

export function toTimeframe(tf: Timeframe) {
  const { period } = useNav.getState();
  if (tf === period.tf) return;
  const now = new Date();
  // Zooming keeps your place; zooming in from a period that holds today lands on today.
  const anchor = +now >= +period.start && +now < +period.end ? now : period.start;
  go({ period: periodOf(tf, anchor) }, TIMEFRAMES.indexOf(tf) > TIMEFRAMES.indexOf(period.tf) ? 'forward' : 'back');
}

export function stepTimeframe(by: 1 | -1): boolean {
  const tf = TIMEFRAMES[TIMEFRAMES.indexOf(useNav.getState().period.tf) + by];
  if (!tf) return false;
  toTimeframe(tf);
  return true;
}

export const stepPeriod = (by: 1 | -1) => go({ period: shiftPeriod(useNav.getState().period, by) }, by > 0 ? 'forward' : 'back');
/** Zooms in on one day of a week, or one month of a year. */
export const zoomTo = (tf: Timeframe, d: Date) => go({ period: periodOf(tf, d) }, 'back');
export function toToday() {
  const { period } = useNav.getState();
  const next = periodOf(period.tf, new Date());
  if (next.key !== period.key) go({ period: next }, +next.start > +period.start ? 'forward' : 'back');
}
export const resetNav = () => useNav.setState({ pillar: 'cover', period: periodOf('daily', new Date()), move: 'none', turn: 0 });

/** The current time, refreshed each minute and whenever the app comes back. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const t = setInterval(tick, 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    return () => (clearInterval(t), sub.remove());
  }, []);
  return now;
}

export type PageProps = { period: Period; now: Date };
