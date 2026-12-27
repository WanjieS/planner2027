import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import type { Pillar } from '../data/types';
import { type Period, periodOf, shiftPeriod, type Timeframe, TIMEFRAMES } from '../lib/time';

/** The nine folders on the Home Hub. */
export const FOLDERS = [
  { id: 'today', name: 'Today', short: 'Today', color: '#C99A62' },
  { id: 'money', name: 'Financial Liberation', short: 'Financial', color: '#A89E94' },
  { id: 'ceo', name: 'CEO Era', short: 'CEO Era', color: '#5E1D26' },
  { id: 'career', name: 'Career', short: 'Career', color: '#1E1916' },
  { id: 'academics', name: 'Academics', short: 'Academics', color: '#8E4C20' },
  { id: 'social', name: 'Networking & Social', short: 'Networking', color: '#D3B586' },
  { id: 'wellness', name: 'Personal Wellness', short: 'Wellness', color: '#6E6359' },
  { id: 'bsc', name: 'Because She Can', short: 'She Can', color: '#9B5C4D' },
  { id: 'opps', name: 'Opportunities', short: 'Apply', color: '#C2956B' },
] as const satisfies readonly { id: 'today' | Pillar; name: string; short: string; color: string }[];
export type FolderId = (typeof FOLDERS)[number]['id'];
export const folder = (id: FolderId) => FOLDERS.find((f) => f.id === id)!;
export const PILLARS = FOLDERS.filter((f): f is Extract<(typeof FOLDERS)[number], { id: Pillar }> => f.id !== 'today');

export type Route = 'home' | 'calendar' | 'settings' | FolderId;
export type Move = 'forward' | 'back' | 'fade' | 'none';
export type Spot = { x: number; y: number; w: number; h: number };
type Nav = {
  route: Route;
  period: Period;
  move: Move;
  /** The folder a workspace unfolded from, so it can fold back into the same place. */
  spot: Spot | null;
  flight: { id: FolderId; spot: Spot; way: 'open' | 'close'; n: number } | null;
};

const fresh = (): Nav => ({ route: 'home', period: periodOf('daily', new Date()), move: 'none', spot: null, flight: null });
export const useNav = create<Nav>(fresh);
let flights = 0;

export const isFolder = (r: Route): r is FolderId => r !== 'home' && r !== 'calendar' && r !== 'settings';

export function go(route: Route, spot: Spot | null = null) {
  const s = useNav.getState();
  if (route === s.route) return;
  const closing = route === 'home' && isFolder(s.route) && s.spot;
  useNav.setState({
    route,
    move: 'fade',
    spot,
    // Today always opens on the present day. The pillars keep the span you were last looking at.
    period: route === 'today' ? periodOf('daily', new Date()) : s.period,
    flight: isFolder(route) && spot ? { id: route, spot, way: 'open', n: ++flights } : closing ? { id: s.route as FolderId, spot: closing, way: 'close', n: ++flights } : null,
  });
}
export const landed = () => useNav.setState({ flight: null });

export function toTimeframe(tf: Timeframe) {
  const { period } = useNav.getState();
  if (tf === period.tf) return;
  const now = new Date();
  // Zooming keeps your place; zooming in from a period that holds today lands on today.
  const anchor = +now >= +period.start && +now < +period.end ? now : period.start;
  useNav.setState({ period: periodOf(tf, anchor), move: TIMEFRAMES.indexOf(tf) > TIMEFRAMES.indexOf(period.tf) ? 'forward' : 'back' });
}

export const stepPeriod = (by: 1 | -1) => useNav.setState((s) => ({ period: shiftPeriod(s.period, by), move: by > 0 ? 'forward' : 'back' }));
/** Goes to the period that holds one date, by default at the zoom already open. */
export function jumpTo(d: Date, tf: Timeframe = useNav.getState().period.tf) {
  const { period } = useNav.getState();
  const next = periodOf(tf, d);
  if (next.key !== period.key || tf !== period.tf) useNav.setState({ period: next, move: +next.start >= +period.start ? 'forward' : 'back' });
}
/** Zooms in on one day of a week, or one month of a year. */
export const zoomTo = (tf: Timeframe, d: Date) => jumpTo(d, tf);
export const toToday = () => jumpTo(new Date());
export const resetNav = () => useNav.setState(fresh());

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
