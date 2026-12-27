import { useEffect } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { cue } from '../platform/feedback';
import { Icon } from './Icon';
import { T } from './kit';
import { C, SPRING } from './theme';

const useWin = create<{ win: { key: number; text: string } | null }>(() => ({ win: null }));

/** Marks a finished goal with a short banner. Keep it for goals, so it stays worth noticing. */
export function celebrate(text: string) {
  useWin.setState({ win: { key: Date.now(), text } });
  cue('done');
  AccessibilityInfo.announceForAccessibility(text);
}

export function Celebration() {
  const win = useWin((s) => s.win);
  return win ? <Banner key={win.key} text={win.text} /> : null;
}

function Banner({ text }: { text: string }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const v = useSharedValue(0);
  const tick = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    v.value = still ? 1 : withSpring(1, SPRING.settle);
    tick.value = withDelay(140, withSpring(1, SPRING.press));
    const out = setTimeout(() => (v.value = withTiming(0, { duration: 180 })), 2300);
    const gone = setTimeout(() => useWin.setState({ win: null }), 2500);
    return () => (clearTimeout(out), clearTimeout(gone));
  }, [v, tick, still]);
  const slide = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: still ? 0 : (v.value - 1) * 70 }] }));
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: tick.value }] }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, top: insets.top + 8, alignItems: 'center' }}>
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.burgundy, borderRadius: 14, paddingVertical: 12, paddingLeft: 12, paddingRight: 18, maxWidth: 420 }, slide]}>
        <Animated.View style={[{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.rouge, alignItems: 'center', justifyContent: 'center' }, pop]}><Icon name="check" size={18} weight={3} /></Animated.View>
        <T kind="strong" color={C.white} style={{ flexShrink: 1 }}>{text}</T>
      </Animated.View>
    </View>
  );
}
