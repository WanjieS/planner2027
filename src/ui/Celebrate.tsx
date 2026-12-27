import { useEffect } from 'react';
import { AccessibilityInfo, useWindowDimensions, View } from 'react-native';
import Animated, { interpolate, type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { create } from 'zustand';
import { cue } from '../platform/feedback';
import { Cut, T } from './kit';
import { Sticker, type StickerName } from './stickers';
import { C } from './theme';

type Party = { key: number; sticker: StickerName; text: string };
const useParty = create<{ party: Party | null }>(() => ({ party: null }));

/** Slaps a sticker on the page with confetti. Keep it for finished goals so it stays special. */
export function celebrate(sticker: StickerName, text: string) {
  useParty.setState({ party: { key: Date.now(), sticker, text } });
  cue('slap');
  AccessibilityInfo.announceForAccessibility(text);
}

export function Celebration() {
  const party = useParty((s) => s.party);
  return party ? <Slap key={party.key} party={party} /> : null;
}

const COLORS = [C.candy, C.rouge, C.butter, C.sage, C.blush, '#B9C6F2'];
const BITS = Array.from({ length: 26 }, (_, i) => {
  const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.3;
  const far = 90 + ((i * 47) % 110);
  return { x: Math.cos(a) * far, y: Math.sin(a) * far * 0.8 - 60, spin: ((i * 97) % 5) * 150 - 300, color: COLORS[i % COLORS.length]!, w: 7 + (i % 3) * 3, round: i % 4 === 0 };
});

function Slap({ party: { sticker, text } }: { party: Party }) {
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const hit = useSharedValue(still ? 1 : 0);
  const fly = useSharedValue(0);
  const leave = useSharedValue(0);
  useEffect(() => {
    hit.value = withSpring(1, { damping: 9, stiffness: 260, mass: 0.7 });
    if (!still) fly.value = withDelay(90, withTiming(1, { duration: 1100 }));
    leave.value = withDelay(1700, withTiming(1, { duration: 260 }));
    const t = setTimeout(() => useParty.setState({ party: null }), 2000);
    return () => clearTimeout(t);
  }, [fly, hit, leave, still]);
  const body = useAnimatedStyle(() => ({
    opacity: Math.min(1, hit.value * 3) * (1 - leave.value),
    transform: [{ scale: interpolate(hit.value, [0, 1], [2.6, 1]) }, { rotate: `${interpolate(hit.value, [0, 1], [24, -7])}deg` }],
  }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: height * 0.3, alignItems: 'center' }}>
      {!still && BITS.map((b, i) => <Bit key={i} b={b} fly={fly} />)}
      <Animated.View style={[{ alignItems: 'center' }, body]}>
        <Sticker name={sticker} size={150} />
        <Cut edge="scallop" fill={C.butter} pad={14} style={{ marginTop: -14 }}><T kind="hand" center style={{ fontSize: 21, maxWidth: 220 }}>{text}</T></Cut>
      </Animated.View>
    </View>
  );
}

function Bit({ b, fly }: { b: (typeof BITS)[number]; fly: SharedValue<number> }) {
  const a = useAnimatedStyle(() => {
    const t = fly.value;
    const out = 1 - (1 - t) ** 3;
    return { opacity: t === 0 ? 0 : interpolate(t, [0, 0.7, 1], [1, 1, 0]), transform: [{ translateX: b.x * out }, { translateY: b.y * out + 190 * t * t }, { rotate: `${b.spin * t}deg` }] };
  });
  return <Animated.View style={[{ position: 'absolute', top: 70, width: b.w, height: b.round ? b.w : b.w * 1.7, borderRadius: b.round ? b.w : 2, backgroundColor: b.color }, a]} />;
}
