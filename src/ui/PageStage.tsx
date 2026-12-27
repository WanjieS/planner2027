import { memo, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { cue } from '../platform/feedback';
import { DotGrid } from './kit';
import { type Move, stepTimeframe } from './nav';
import { C, SPRING } from './theme';

type Leaf = { key: string; node: ReactNode };

/**
 * The paper itself. Changing timeframe peels a page around its left edge; changing pillar slides a
 * new sheet in from above or below. Dragging sideways lifts the corner before the page commits.
 */
export function PageStage({ pageKey, move, children }: { pageKey: string; move: Move; children: ReactNode }) {
  const still = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [old, setOld] = useState<(Leaf & { move: Move }) | null>(null);
  const shown = useRef<Leaf>({ key: pageKey, node: children });
  const t = useSharedValue(1);
  const lift = useSharedValue(0);

  if (shown.current.key !== pageKey && old?.key !== shown.current.key) {
    // Keep the outgoing page on screen while it leaves.
    setOld({ ...shown.current, move });
  }
  useLayoutEffect(() => {
    if (shown.current.key === pageKey) {
      shown.current = { key: pageKey, node: children };
      return;
    }
    shown.current = { key: pageKey, node: children };
    const clear = () => setOld(null);
    if (still || move === 'none') {
      t.value = 1;
      clear();
      return;
    }
    cue('page');
    lift.value = withTiming(0, { duration: 120 });
    t.value = 0;
    const end = (done?: boolean) => {
      'worklet';
      if (done) runOnJS(clear)();
    };
    t.value = move === 'forward' || move === 'back' ? withTiming(1, { duration: 560 }, end) : withSpring(1, { damping: 15, stiffness: 150, mass: 0.8 }, end);
  }, [pageKey, children, move, still, t, lift]);

  const pan = Gesture.Pan()
    .activeOffsetX([-28, 28])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      if (!still) lift.value = Math.max(-1, Math.min(1, e.translationX / 220));
    })
    .onEnd((e) => {
      const far = Math.abs(e.translationX) > 80 || Math.abs(e.velocityX) > 700;
      lift.value = withSpring(0, SPRING.bounce);
      if (far) runOnJS(stepTimeframe)(e.translationX < 0 ? 1 : -1);
    });

  const mv = old?.move ?? 'none';
  const { h } = box;
  const under = mv === 'back';

  const incoming = useAnimatedStyle(() => {
    const k = t.value;
    if (mv === 'back') return { opacity: 1, transform: [{ perspective: 1600 }, { rotateY: `${interpolate(k, [0, 1], [-104, 0])}deg` }] };
    if (mv === 'down' || mv === 'up') return { opacity: 1, transform: [{ perspective: 1600 }, { translateY: (1 - k) * h * (mv === 'down' ? 1 : -1) }] };
    return { opacity: 1, transform: [{ perspective: 1600 }, { rotateY: `${Math.min(0, lift.value) * 16}deg` }, { translateX: Math.max(0, lift.value) * 18 }] };
  });
  const outgoing = useAnimatedStyle(() => {
    const k = t.value;
    if (mv === 'forward') return { opacity: interpolate(k, [0, 0.82, 1], [1, 1, 0]), transform: [{ perspective: 1600 }, { rotateY: `${interpolate(k, [0, 1], [0, -104])}deg` }] };
    if (mv === 'down' || mv === 'up') return { opacity: 1 - Math.min(1, k) * 0.5, transform: [{ perspective: 1600 }, { translateY: k * (mv === 'down' ? -46 : 46) }] };
    return { opacity: 1, transform: [{ perspective: 1600 }, { translateY: 0 }] };
  });
  // The turning page throws a shadow on the one beneath it, and darkens as it tilts away.
  const shadeUnder = useAnimatedStyle(() => ({ opacity: mv === 'forward' ? (1 - t.value) * 0.32 : mv === 'back' ? t.value * 0.32 : 0 }));
  const shadeTop = useAnimatedStyle(() => ({ opacity: mv === 'forward' ? t.value * 0.3 : mv === 'back' ? (1 - t.value) * 0.3 : 0 }));

  const leaf = (l: Leaf, style: typeof incoming, shade: typeof shadeUnder, live: boolean) => (
    <Animated.View key={l.key} pointerEvents={live ? 'auto' : 'none'} accessibilityElementsHidden={!live} importantForAccessibility={live ? 'auto' : 'no-hide-descendants'} style={[StyleSheet.absoluteFill, { transformOrigin: 'left', backgroundColor: C.linen, borderTopLeftRadius: 14, overflow: 'hidden' }, style]}>
      <Sheet w={box.w} h={h}>{l.node}</Sheet>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.ink }, shade]} />
    </Animated.View>
  );
  const now = { key: pageKey, node: children };

  return (
    <GestureDetector gesture={pan}>
      <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {under && old && leaf(old, outgoing, shadeUnder, false)}
        {(mv === 'down' || mv === 'up') && old && leaf(old, outgoing, shadeUnder, false)}
        {leaf(now, incoming, mv === 'forward' ? shadeUnder : shadeTop, true)}
        {mv === 'forward' && old && leaf(old, outgoing, shadeTop, false)}
      </View>
    </GestureDetector>
  );
}

const Sheet = memo(function Sheet({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  return (
    <>
      {w > 0 && <DotGrid w={w} h={h} />}
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 14, paddingBottom: 90, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        {children}
      </ScrollView>
    </>
  );
});
