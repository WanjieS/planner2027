import { useEffect } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { cue } from '../platform/feedback';
import { T } from './kit';
import { C, SLOW } from './theme';

const useWin = create<{ win: { key: number; text: string } | null }>(() => ({ win: null }));

/** Marks a finished goal with one quiet line. Keep it for goals, so it stays worth noticing. */
export function celebrate(text: string) {
  useWin.setState({ win: { key: Date.now(), text } });
  cue('done');
  AccessibilityInfo.announceForAccessibility(text);
}

export function Celebration() {
  const win = useWin((s) => s.win);
  return win ? <Note key={win.key} text={win.text} /> : null;
}

function Note({ text }: { text: string }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const v = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    v.value = withTiming(1, SLOW);
    const out = setTimeout(() => (v.value = withTiming(0, { duration: 500 })), 2800);
    const gone = setTimeout(() => useWin.setState({ win: null }), 3350);
    return () => (clearTimeout(out), clearTimeout(gone));
  }, [v]);
  const a = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: still ? 0 : (v.value - 1) * 16 }] }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 22, right: 22, top: insets.top + 12, alignItems: 'center' }}>
      <Animated.View style={[{ backgroundColor: C.obsidian, borderRadius: 26, paddingVertical: 13, paddingHorizontal: 26, maxWidth: 420, borderWidth: 1, borderColor: C.champagne }, a]}>
        <T kind="quote" color={C.ivory} center style={{ fontSize: 19, lineHeight: 24 }}>{text}</T>
      </Animated.View>
    </View>
  );
}
