import { useEffect } from 'react';
import { Image } from 'react-native';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { EDGE, useLayout } from './layout';
import { landed, useNav } from './nav';
import { PRINT } from './prints';
import { EASE } from './theme';

export const RIBBON = 16;
/** A print keeps its shape however wide the page is. */
export const printSize = (page: number) => ({ width: Math.max(640, page), height: Math.max(640, page) / 4 });

/** The print leaves its folder and settles as the ribbon along the top of the workspace, or goes back again. */
export function Flight({ top }: { top: number }) {
  const flight = useNav((s) => s.flight);
  const still = useReducedMotion();
  useEffect(() => {
    if (flight && still) landed();
  }, [flight, still]);
  return flight && !still ? <Print key={flight.n} top={top} {...flight} /> : null;
}

function Print({ id, spot, way, top }: NonNullable<ReturnType<typeof useNav.getState>['flight']> & { top: number }) {
  const { page: w, stage, left, tablet } = useLayout();
  const x = left + (stage - w) / 2;
  const open = way === 'open';
  const v = useSharedValue(open ? 0 : 1);
  useEffect(() => {
    v.value = withTiming(open ? 1 : 0, { duration: open ? 640 : 520, easing: EASE }, (done) => done && runOnJS(landed)());
  }, [v, open]);
  // Only the front of the folder, below its tab.
  const face = { x: spot.x + spot.w * 0.073, y: spot.y + spot.h * 0.215, w: spot.w * 0.854, h: spot.h * 0.66 };
  const box = useAnimatedStyle(() => ({
    left: interpolate(v.value, [0, 1], [face.x, x]),
    top: interpolate(v.value, [0, 1], [face.y, top + (tablet ? EDGE : 0)]),
    width: interpolate(v.value, [0, 1], [face.w, w]),
    height: interpolate(v.value, [0, 1], [face.h, RIBBON]),
    borderRadius: interpolate(v.value, [0, 1], [12, tablet ? 10 : 0]),
    opacity: open ? interpolate(v.value, [0, 0.02], [0, 1], 'clamp') : interpolate(v.value, [0, 0.12, 1], [0, 1, 1]),
  }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', overflow: 'hidden' }, box]}>
      <Image source={PRINT[id].ribbon} style={printSize(w)} resizeMode="cover" />
    </Animated.View>
  );
}
