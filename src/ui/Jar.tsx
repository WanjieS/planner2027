import { useEffect } from 'react';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';
import { useSpringTo } from './kit';
import { C, SPRING } from './theme';

const APath = Animated.createAnimatedComponent(Path);
const GLASS = 'M34 34Q18 40 18 58V124Q18 140 34 140H96Q112 140 112 124V58Q112 40 96 34Z';
const TOP = 46;
const BOTTOM = 140;

/** The savings jar. The pink level is the real share of the goal, with a slow slosh on top. */
export function Jar({ share, size = 130 }: { share: number; size?: number }) {
  const level = useSpringTo(Math.max(0, Math.min(1, share)), SPRING.settle);
  const phase = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (!still) phase.value = withRepeat(withTiming(Math.PI * 2, { duration: 3600, easing: Easing.linear }), -1);
  }, [phase, still]);
  const liquid = (offset: number, amp: number) => {
    'worklet';
    const y = BOTTOM - level.value * (BOTTOM - TOP);
    let d = `M14 150L14 ${y}`;
    for (let x = 14; x <= 116; x += 6) d += `L${x} ${y + (level.value > 0.005 ? Math.sin(x / 15 + phase.value + offset) * amp : 0)}`;
    return `${d}L116 150Z`;
  };
  const back = useAnimatedProps(() => ({ d: liquid(1.8, 3.2) }));
  const front = useAnimatedProps(() => ({ d: liquid(0, 2.4) }));
  return (
    <Svg width={size} height={size * 1.15} viewBox="0 0 130 150" pointerEvents="none">
      <Defs><ClipPath id="glass"><Path d={GLASS} /></ClipPath></Defs>
      <Path d={GLASS} fill="#fff" fillOpacity={0.9} stroke="#fff" strokeWidth={12} strokeLinejoin="round" />
      <G clipPath="url(#glass)">
        <APath animatedProps={back} fill={C.cherry} />
        <APath animatedProps={front} fill={C.candy} />
      </G>
      <Path d={GLASS} fill="none" stroke={C.ink} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M28 62V104" stroke="#fff" strokeOpacity={0.85} strokeWidth={6} strokeLinecap="round" />
      <Path d="M32 20H98Q102 20 102 24V32Q102 36 98 36H32Q28 36 28 32V24Q28 20 32 20Z" fill={C.butter} stroke={C.ink} strokeWidth={3} />
      <Path d="M65 34Q44 20 42 34Q42 46 65 37Q88 46 88 34Q86 20 65 34Z" fill={C.rouge} stroke={C.ink} strokeWidth={2.6} strokeLinejoin="round" />
      <Path d="M42 92Q65 84 88 92V114Q65 106 42 114Z" fill={C.cream} stroke={C.ink} strokeWidth={2.4} strokeLinejoin="round" />
    </Svg>
  );
}
