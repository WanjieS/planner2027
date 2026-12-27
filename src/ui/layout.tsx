import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

/** The bar down the left of a tablet, with the desk showing around it. */
export const RAIL = 108;
export const EDGE = 14;
const PAGE = 1240;

/**
 * Phones get one column and a bar along the bottom. From 700 points, which is a tablet held upright,
 * the bar moves to the left side and pages lay out in two columns. From 1000 there is room for more.
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const tablet = width >= 700;
  const stage = tablet ? width - RAIL - EDGE : width;
  return { tablet, broad: width >= 1000, short: height < 560, width, stage, page: Math.min(stage, PAGE), left: tablet ? RAIL : 0 };
}
export const PAGE_WIDTH = PAGE;

/** Two halves side by side on a tablet, one above the other on a phone. Turning the device keeps what is typed. */
export function Split({ a, b, broadOnly, weight = 1, gap = 32, inner }: { a: ReactNode; b: ReactNode; /** Waits for a tablet on its side. */ broadOnly?: boolean; weight?: number; gap?: number; inner?: number }) {
  const { tablet, broad } = useLayout();
  const side = broadOnly ? broad : tablet;
  return (
    <View style={side ? { flexDirection: 'row', gap, alignItems: 'flex-start' } : { gap: inner }}>
      <View style={[{ gap: inner }, side && { flex: weight, minWidth: 0 }]}>{a}</View>
      <View style={[{ gap: inner }, side && { flex: 1, minWidth: 0 }]}>{b}</View>
    </View>
  );
}
