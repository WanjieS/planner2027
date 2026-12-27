import { type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Pressable, type PressableProps, type StyleProp, Text, TextInput, type TextInputProps, type TextProps, type TextStyle, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, type WithSpringConfig } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
import { cue } from '../platform/feedback';
import { type Edge, edgePath, wave } from './shapes';
import { Sticker, type StickerName } from './stickers';
import { C, F, SPRING } from './theme';

/* ---------- words ---------- */

const TYPE = {
  display: { fontFamily: F.display, fontSize: 32, lineHeight: 37, color: C.burgundy },
  title: { fontFamily: F.display, fontSize: 21, lineHeight: 26, color: C.burgundy },
  body: { fontFamily: F.body, fontSize: 15, lineHeight: 21, color: C.ink },
  strong: { fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: C.ink },
  small: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: C.soft },
  hand: { fontFamily: F.hand, fontSize: 19, lineHeight: 22, color: C.burgundy },
} satisfies Record<string, TextStyle>;

export function T({ kind = 'body', color, center, style, ...rest }: TextProps & { kind?: keyof typeof TYPE; color?: string; center?: boolean }) {
  return <Text maxFontSizeMultiplier={1.35} {...rest} style={[TYPE[kind], color ? { color } : null, center ? { textAlign: 'center' } : null, style]} />;
}

/** A number that springs to its target, or jumps there when the phone asks for less motion. */
export function useSpringTo(target: number, config: WithSpringConfig = SPRING.bounce) {
  const v = useSharedValue(target);
  const still = useReducedMotion();
  useEffect(() => {
    v.value = still ? target : withSpring(target, config);
  }, [target, still, config, v]);
  return v;
}

/** Steps a headline down when it is longer than its box usually holds. Phones then fine-tune the fit. */
export const fitSize = (text: string, size: number, fits: number) => {
  const fontSize = Math.max(size * 0.58, Math.min(size, (size * fits) / Math.max(1, text.length)));
  return { fontSize, lineHeight: Math.round(fontSize * 1.25) };
};

/* ---------- layout ---------- */

export const Row = ({ gap = 8, style, children, wrap, between }: { gap?: number; style?: StyleProp<ViewStyle>; children: ReactNode; wrap?: boolean; between?: boolean }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, wrap && { flexWrap: 'wrap' }, between && { justifyContent: 'space-between' }, style]}>{children}</View>
);

/* ---------- paper ---------- */

/** A piece of cut paper with a stacked shadow. The edge decides what it is: a stamp, a receipt, a note. */
export function Cut({ edge = 'wobble', fill = C.cream, line, dots, tilt = 0, seed = 1, pad = 16, style, children }: {
  edge?: Edge; fill?: string; line?: string; dots?: string; tilt?: number; seed?: number; pad?: number; style?: StyleProp<ViewStyle>; children?: ReactNode;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const id = useId().replace(/\W/g, '');
  const d = useMemo(() => edgePath(edge, box.w, box.h, seed), [edge, box.w, box.h, seed]);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - box.w) > 0.5 || Math.abs(height - box.h) > 0.5) setBox({ w: width, h: height });
  };
  return (
    <View onLayout={onLayout} style={[{ padding: pad }, tilt ? { transform: [{ rotate: `${tilt}deg` }] } : null, style]}>
      {box.w > 0 && (
        <Svg pointerEvents="none" width={box.w} height={box.h + 8} style={{ position: 'absolute', left: 0, top: 0 }}>
          {dots && (
            <Defs>
              <Pattern id={id} width={14} height={14} patternUnits="userSpaceOnUse">
                <Circle cx={3.5} cy={3.5} r={2.4} fill={dots} />
                <Circle cx={10.5} cy={10.5} r={2.4} fill={dots} />
              </Pattern>
            </Defs>
          )}
          <Path d={d} fill={C.burgundy} fillOpacity={0.06} transform="translate(0 6)" />
          <Path d={d} fill={C.burgundy} fillOpacity={0.1} transform="translate(0 2.5)" />
          <Path d={d} fill={fill} stroke={line ?? 'none'} strokeWidth={line ? 1.5 : 0} />
          {dots && <Path d={d} fill={`url(#${id})`} />}
        </Svg>
      )}
      {children}
    </View>
  );
}

/** A strip of washi tape holding something down. */
export const Tape = ({ color = C.sage, w = 64, tilt = -4, style }: { color?: string; w?: number; tilt?: number; style?: StyleProp<ViewStyle> }) => (
  <Svg pointerEvents="none" width={w} height={20} style={[{ position: 'absolute', top: -9, alignSelf: 'center', transform: [{ rotate: `${tilt}deg` }] }, style]}>
    <Path d={`M3 0L0 4L3 8L0 12L3 16L1 20H${w - 1}L${w - 3} 16L${w} 12L${w - 3} 8L${w} 4L${w - 3} 0Z`} fill={color} fillOpacity={0.88} />
    <Path d={`M8 20L20 0M24 20L36 0M40 20L52 0M56 20L68 0`} stroke="#fff" strokeOpacity={0.45} strokeWidth={4} />
  </Svg>
);

export const Pin = ({ color = '#D9304F', style }: { color?: string; style?: StyleProp<ViewStyle> }) => (
  <Svg pointerEvents="none" width={22} height={26} style={[{ position: 'absolute', top: -10, alignSelf: 'center' }, style]}>
    <Path d="M12 14L15 24" stroke={C.soft} strokeWidth={2} strokeLinecap="round" />
    <Circle cx={11} cy={10} r={8} fill={color} stroke={C.ink} strokeWidth={1.6} />
    <Circle cx={8.5} cy={7} r={2.2} fill="#fff" fillOpacity={0.8} />
  </Svg>
);

export function Wave({ color = C.cherry, amp = 3, h = 10, waves = 9 }: { color?: string; amp?: number; h?: number; waves?: number }) {
  const [w, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: h, marginVertical: 6 }}>
      {w > 0 && (
        <Svg width={w} height={h}>
          <Path d={wave(w, amp, 0, waves).replace(/^M0 0L/, 'M').replace(/L[^L]*Z$/, '')} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
        </Svg>
      )}
    </View>
  );
}

/* ---------- things you press ---------- */

const APress = Animated.createAnimatedComponent(Pressable);

/** Everything tappable goes through here: the same squish, the same small sound, a 44 pt target. */
export function Press({ onPress, label, style, children, quiet, squish = 0.94, ...rest }: Omit<PressableProps, 'style' | 'children'> & { label?: string; style?: StyleProp<ViewStyle>; children: ReactNode; quiet?: boolean; squish?: number }) {
  const s = useSharedValue(1);
  const still = useReducedMotion();
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APress
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      {...rest}
      onPressIn={() => {
        if (!still) s.value = withSpring(squish, SPRING.press);
      }}
      onPressOut={() => {
        s.value = withSpring(1, SPRING.bounce);
      }}
      onPress={(e) => {
        if (!quiet) cue('tap');
        onPress?.(e);
      }}
      style={[style, rest.disabled ? { opacity: 0.45 } : null, a]}
    >
      {children}
    </APress>
  );
}

/** The main action on any surface: a ribbon with swallow-tail ends. */
export function Ribbon({ title, onPress, disabled, color = C.candy, small, style }: { title: string; onPress: () => void; disabled?: boolean; color?: string; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const [w, setW] = useState(0);
  const h = small ? 40 : 50;
  return (
    <Press onPress={onPress} disabled={disabled} label={title} style={[{ minHeight: 44, justifyContent: 'center' }, style]}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: h, paddingHorizontal: 26, justifyContent: 'center' }}>
        {w > 0 && (
          <Svg width={w} height={h + 5} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
            <Path d={`M0 0H${w}L${w - 12} ${h / 2}L${w} ${h}H0L12 ${h / 2}Z`} fill={C.burgundy} fillOpacity={0.2} transform="translate(0 4)" />
            <Path d={`M0 0H${w}L${w - 12} ${h / 2}L${w} ${h}H0L12 ${h / 2}Z`} fill={color} />
            <Path d={`M10 5H${w - 10}M10 ${h - 5}H${w - 10}`} stroke="#fff" strokeOpacity={0.75} strokeWidth={1.6} strokeDasharray="5 4" />
          </Svg>
        )}
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: F.bold, fontSize: small ? 14 : 16, color: C.ink, textAlign: 'center' }}>{title}</Text>
      </View>
    </Press>
  );
}

export const TextButton = ({ title, onPress, color = C.burgundy, disabled }: { title: string; onPress: () => void; color?: string; disabled?: boolean }) => (
  <Press onPress={onPress} label={title} disabled={disabled} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
    <T kind="strong" color={color} style={{ textDecorationLine: 'underline', textDecorationColor: C.candy }}>{title}</T>
  </Press>
);

export const Chip = ({ title, on, onPress, color = C.candy }: { title: string; on?: boolean; onPress?: () => void; color?: string }) => (
  <Press onPress={onPress} disabled={!onPress} label={title} accessibilityState={{ selected: !!on }} style={{ minHeight: 36, paddingHorizontal: 13, borderRadius: 18, justifyContent: 'center', backgroundColor: on ? color : C.cream, borderWidth: 1.5, borderColor: on ? C.burgundy : C.cherry, opacity: 1 }}>
    <T kind="small" color={on ? C.ink : C.soft}>{title}</T>
  </Press>
);

/** A small label that only informs. */
export const Tag = ({ title, color = C.blush }: { title: string; color?: string }) => (
  <View style={{ backgroundColor: color, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}>
    <T kind="small" color={C.burgundy} style={{ fontSize: 12, lineHeight: 16 }}>{title}</T>
  </View>
);

export function Choice<V extends string>({ options, value, onChange, labels }: { options: readonly V[]; value: V; onChange: (v: V) => void; labels?: Partial<Record<V, string>> }) {
  return (
    <Row wrap gap={8}>
      {options.map((o) => <Chip key={o} title={labels?.[o] ?? o} on={o === value} onPress={() => onChange(o)} />)}
    </Row>
  );
}

export function Toggle({ title, note, value, onChange }: { title: string; note?: string; value: boolean; onChange: (v: boolean) => void }) {
  const x = useSpringTo(value ? 1 : 0);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 22 }, { rotate: `${x.value * 72}deg` }] }));
  return (
    <Press onPress={() => onChange(!value)} label={title} accessibilityRole="switch" accessibilityState={{ checked: value }} squish={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 6 }}>
      <View style={{ flex: 1 }}>
        <T kind="strong">{title}</T>
        {note ? <T kind="small">{note}</T> : null}
      </View>
      <View style={{ width: 56, height: 32, borderRadius: 16, backgroundColor: value ? C.sage : C.line, borderWidth: 1.5, borderColor: value ? '#7C9661' : '#C9AEB3', justifyContent: 'center' }}>
        <Animated.View style={[{ width: 32 }, knob]}><Sticker name="flower" size={30} die={false} /></Animated.View>
      </View>
    </Press>
  );
}

export function Field({ label, hint, style, ...rest }: TextInputProps & { label: string; hint?: string }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <T kind="small">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#9A7680"
        maxFontSizeMultiplier={1.35}
        {...rest}
        onFocus={(e) => (setFocus(true), rest.onFocus?.(e))}
        onBlur={(e) => (setFocus(false), rest.onBlur?.(e))}
        style={[{ fontFamily: F.medium, fontSize: 17, color: C.ink, minHeight: 46, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#fff', borderWidth: 1.5, borderBottomWidth: 3, borderColor: focus ? C.rouge : C.cherry, borderRadius: 10 }, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }, style]}
      />
      {hint ? <T kind="small">{hint}</T> : null}
    </View>
  );
}

/** The tick box: an empty bud that blooms into a flower. */
export function Bloom({ on, size = 32 }: { on: boolean; size?: number }) {
  const v = useSpringTo(on ? 1 : 0);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: v.value }, { rotate: `${(1 - v.value) * -120}deg` }] }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 32 32" style={{ position: 'absolute' }}>
        <Path d="M16 4Q22 3 26 9Q30 15 27 22Q22 29 15 28Q7 27 5 20Q3 12 8 7Q12 4 16 4Z" fill="#fff" stroke={on ? 'none' : C.candy} strokeWidth={2} strokeDasharray="4 3" />
      </Svg>
      <Animated.View style={a}><Sticker name="flower" size={size + 6} /></Animated.View>
    </View>
  );
}

/* ---------- reading aids ---------- */

/** A drawn track with a wavy fill. Always paired with the numbers in words. */
export function Meter({ value, max, color = C.candy, label, h = 16 }: { value: number; max: number; color?: string; label: string; h?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const w = useSpringTo(pct, SPRING.settle);
  const a = useAnimatedStyle(() => ({ width: `${Math.max(0, w.value) * 100}%` }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }} style={{ height: h, borderRadius: h / 2, backgroundColor: C.blush, borderWidth: 1.5, borderColor: C.burgundy, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', backgroundColor: color, borderRightWidth: pct > 0 && pct < 1 ? 1.5 : 0, borderColor: C.burgundy }, a]} />
    </View>
  );
}

export const Empty = ({ sticker = 'bear', title, body, action, onAction }: { sticker?: StickerName; title: string; body: string; action?: string; onAction?: () => void }) => (
  <View style={{ alignItems: 'center', paddingVertical: 14, paddingHorizontal: 8, gap: 4 }}>
    <Sticker name={sticker} size={76} tilt={-6} />
    <T kind="hand" center style={{ marginTop: 6 }}>{title}</T>
    <T kind="small" center>{body}</T>
    {action && onAction ? <Ribbon small title={action} onPress={onAction} style={{ marginTop: 8 }} /> : null}
  </View>
);

export function Heading({ children, action, onAction }: { children: string; action?: string; onAction?: () => void }) {
  return (
    <Row between style={{ marginTop: 26, marginBottom: 8, minHeight: 32 }}>
      <T kind="title" accessibilityRole="header" style={{ flex: 1 }}>{children}</T>
      {action && onAction ? <TextButton title={action} onPress={onAction} /> : null}
    </Row>
  );
}

/** Faint planner dots printed on the page. */
export const DotGrid = ({ w, h }: { w: number; h: number }) => (
  <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute' }}>
    <Defs>
      <Pattern id="grid" width={18} height={18} patternUnits="userSpaceOnUse"><Circle cx={9} cy={9} r={0.9} fill={C.cherry} /></Pattern>
    </Defs>
    <Rect width={w} height={h} fill="url(#grid)" />
  </Svg>
);
