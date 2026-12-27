import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { T, useEaseTo } from './kit';
import { C, EASE } from './theme';

const ACircle = Animated.createAnimatedComponent(Circle);
const RING = { duration: 1100, easing: EASE };

/** A fine champagne ring. When it closes, light travels round it once. */
export function Ring({ pct, size = 118, stroke = 3.5, label, note }: { pct: number; size?: number; stroke?: number; label: string; note: string }) {
  const r = (size - stroke) / 2 - 2;
  const round = 2 * Math.PI * r;
  const v = useEaseTo(pct / 100, RING);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: round * (1 - Math.min(1, Math.max(0, v.value))) }));
  const still = useReducedMotion();
  const turn = useSharedValue(0);
  const glow = useSharedValue(0);
  const full = pct >= 100;
  useEffect(() => {
    if (!full || still) return;
    turn.value = 0;
    turn.value = withDelay(500, withTiming(360, { duration: 1700, easing: EASE }));
    glow.value = withDelay(500, withSequence(withTiming(1, { duration: 300 }), withDelay(700, withTiming(0, { duration: 700 }))));
  }, [full, still, turn, glow]);
  const shimmer = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ rotate: `${turn.value}deg` }] }));
  const c = size / 2;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`${label}, ${note}`} accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ alignItems: 'center', gap: 10 }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <Circle cx={c} cy={c} r={r} stroke={C.bone} strokeWidth={stroke} fill="none" />
          {pct > 0 && <ACircle cx={c} cy={c} r={r} stroke={C.champagne} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={round} animatedProps={arc} transform={`rotate(-90 ${c} ${c})`} />}
        </Svg>
        <Animated.View style={[{ position: 'absolute', width: size, height: size }, shimmer]}>
          <Svg width={size} height={size}>
            <Defs><LinearGradient id="light" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" /><Stop offset="1" stopColor="#FFF9EE" stopOpacity="1" /></LinearGradient></Defs>
            <Circle cx={c} cy={c} r={r} stroke="url(#light)" strokeWidth={stroke + 1.5} fill="none" strokeLinecap="round" strokeDasharray={[round * 0.16, round]} transform={`rotate(-90 ${c} ${c})`} />
          </Svg>
        </Animated.View>
        <T kind="display" maxFontSizeMultiplier={1.15} style={{ fontSize: size * 0.28, lineHeight: size * 0.34 }}>{pct}%</T>
      </View>
      <View style={{ alignItems: 'center' }}><T kind="micro">{label}</T><T kind="small">{note}</T></View>
    </View>
  );
}
