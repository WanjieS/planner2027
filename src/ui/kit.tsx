import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, Text, TextInput, type TextInputProps, type TextProps, type TextStyle, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, type WithSpringConfig } from 'react-native-reanimated';
import { cue } from '../platform/feedback';
import { Icon, type IconName } from './Icon';
import { C, F, GUTTER, SPRING } from './theme';

/* ---------- words ---------- */

const TYPE = {
  hero: { fontFamily: F.bold, fontSize: 50, lineHeight: 56, letterSpacing: -1.25, color: C.ink },
  display: { fontFamily: F.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.9, color: C.ink },
  title: { fontFamily: F.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: C.ink },
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 23, color: C.ink },
  strong: { fontFamily: F.semi, fontSize: 16, lineHeight: 22, letterSpacing: -0.1, color: C.ink },
  small: { fontFamily: F.medium, fontSize: 14, lineHeight: 19, color: C.soft },
} satisfies Record<string, TextStyle>;

export function T({ kind = 'body', color, center, style, ...rest }: TextProps & { kind?: keyof typeof TYPE; color?: string; center?: boolean }) {
  return <Text maxFontSizeMultiplier={1.35} {...rest} style={[TYPE[kind], color ? { color } : null, center ? { textAlign: 'center' } : null, style]} />;
}

/** A number that moves to its target, or jumps there when the phone asks for less motion. */
export function useSpringTo(target: number, config: WithSpringConfig = SPRING.settle) {
  const v = useSharedValue(target);
  const still = useReducedMotion();
  useEffect(() => {
    v.value = still ? target : withSpring(target, config);
  }, [target, still, config, v]);
  return v;
}

/** Steps a headline down when it is longer than its box usually holds. Phones then fine-tune the fit. */
export const fitSize = (text: string, size: number, fits: number) => {
  const fontSize = Math.max(size * 0.55, Math.min(size, (size * fits) / Math.max(1, text.length)));
  return { fontSize, lineHeight: Math.round(fontSize * 1.15), letterSpacing: fontSize * -0.025 };
};

/* ---------- layout ---------- */

export const Row = ({ gap = 8, style, children, wrap, between }: { gap?: number; style?: StyleProp<ViewStyle>; children: ReactNode; wrap?: boolean; between?: boolean }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, wrap && { flexWrap: 'wrap' }, between && { justifyContent: 'space-between' }, style]}>{children}</View>
);

/** A flat block of colour. White cards carry a hairline so they still have an edge. */
export const Card = ({ fill = C.blush, pad = 16, style, children }: { fill?: string; pad?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) => (
  <View style={[{ backgroundColor: fill, padding: pad, borderRadius: 16 }, fill === C.white && { borderWidth: 1, borderColor: C.line }, style]}>{children}</View>
);

export const Rule = ({ style }: { style?: StyleProp<ViewStyle> }) => <View style={[{ height: 1, backgroundColor: C.line }, style]} />;

/**
 * The pink field at the top of a page: what is being measured, the number, and what to do about it.
 * It runs edge to edge and joins the header above.
 */
export function Hero({ label, value, note, children }: { label: string; value: string; note?: string; children?: ReactNode }) {
  return (
    <View style={{ backgroundColor: C.pastel, marginHorizontal: -GUTTER, paddingHorizontal: GUTTER, paddingTop: 14, paddingBottom: 24 }}>
      <T kind="small" color={C.burgundy}>{label}</T>
      <T kind="hero" adjustsFontSizeToFit numberOfLines={1} style={fitSize(value, 50, 12)}>{value}</T>
      {note ? <T kind="small" color={C.burgundy} style={{ marginTop: 2 }}>{note}</T> : null}
      {children ? <View style={{ marginTop: 16, gap: 14 }}>{children}</View> : null}
    </View>
  );
}

/* ---------- things you press ---------- */

const APress = Animated.createAnimatedComponent(Pressable);

/** Everything tappable goes through here: the same small give, the same quiet sound, a 44 pt target. */
export function Press({ onPress, label, style, children, quiet, give = 0.97, ...rest }: Omit<PressableProps, 'style' | 'children'> & { label?: string; style?: StyleProp<ViewStyle>; children: ReactNode; quiet?: boolean; give?: number }) {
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
        if (!still) s.value = withSpring(give, SPRING.press);
      }}
      onPressOut={() => {
        s.value = withSpring(1, SPRING.press);
      }}
      onPress={(e) => {
        if (!quiet) cue('tap');
        onPress?.(e);
      }}
      style={[style, rest.disabled ? { opacity: 0.4 } : null, a]}
    >
      {children}
    </APress>
  );
}

const TONE = {
  main: { bg: C.rouge, fg: C.ink },
  /** For use on the pink field, where pink on pink would disappear. */
  dark: { bg: C.burgundy, fg: C.white },
  light: { bg: C.white, fg: C.ink },
  soft: { bg: C.blush, fg: C.ink },
} as const;

export function Button({ title, label = title, onPress, disabled, tone = 'main', icon, small, style }: { title: string; label?: string; onPress: () => void; disabled?: boolean; tone?: keyof typeof TONE; icon?: IconName; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const { bg, fg } = TONE[tone];
  return (
    <Press onPress={onPress} disabled={disabled} label={label} style={[{ minHeight: small ? 44 : 52, paddingHorizontal: small ? 14 : 18, borderRadius: 12, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, style]}>
      {icon && <Icon name={icon} size={18} color={fg} weight={2.2} />}
      {title ? <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: F.semi, fontSize: small ? 15 : 16, letterSpacing: -0.1, color: fg }}>{title}</Text> : null}
    </Press>
  );
}

export const TextButton = ({ title, onPress, color = C.link, disabled }: { title: string; onPress: () => void; color?: string; disabled?: boolean }) => (
  <Press onPress={onPress} label={title} disabled={disabled} style={{ minHeight: 44, justifyContent: 'center' }}>
    <T kind="strong" color={color} style={{ fontSize: 15 }}>{title}</T>
  </Press>
);

export const IconButton = ({ name, label, onPress, color = C.ink, fill, size = 22 }: { name: IconName; label: string; onPress: () => void; color?: string; fill?: string; size?: number }) => (
  <Press onPress={onPress} label={label} hitSlop={2} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={name} size={size} color={color} />
  </Press>
);

export const Chip = ({ title, on, onPress }: { title: string; on?: boolean; onPress?: () => void }) => (
  <Press onPress={onPress} disabled={!onPress} label={title} accessibilityState={{ selected: !!on }} style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center', backgroundColor: on ? C.burgundy : C.blush, opacity: 1 }}>
    <T kind="small" color={on ? C.white : C.ink}>{title}</T>
  </Press>
);

/** A small label that only informs. */
export const Tag = ({ title, color = C.blush }: { title: string; color?: string }) => (
  <View style={{ backgroundColor: color, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
    <T kind="small" color={C.burgundy} style={{ fontSize: 13, lineHeight: 16 }}>{title}</T>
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
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 20 }] }));
  return (
    <Press onPress={() => onChange(!value)} label={title} accessibilityRole="switch" accessibilityState={{ checked: value }} give={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingVertical: 6 }}>
      <View style={{ flex: 1, gap: 1 }}>
        <T kind="strong">{title}</T>
        {note ? <T kind="small">{note}</T> : null}
      </View>
      <View style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: value ? C.rouge : '#D9C3C9', padding: 3 }}>
        <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.white }, knob]} />
      </View>
    </Press>
  );
}

export function Field({ label, hint, style, ...rest }: TextInputProps & { label: string; hint?: string }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T kind="small" color={C.ink}>{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#8F6A73"
        maxFontSizeMultiplier={1.35}
        {...rest}
        onFocus={(e) => (setFocus(true), rest.onFocus?.(e))}
        onBlur={(e) => (setFocus(false), rest.onBlur?.(e))}
        style={[{ fontFamily: F.medium, fontSize: 16, color: C.ink, minHeight: 50, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: focus ? C.white : C.mist, borderWidth: 1.5, borderColor: focus ? C.rouge : C.line, borderRadius: 12, outlineWidth: 0 }, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }, style]}
      />
      {hint ? <T kind="small">{hint}</T> : null}
    </View>
  );
}

export function Check({ on, size = 26 }: { on: boolean; size?: number }) {
  const v = useSpringTo(on ? 1 : 0, SPRING.press);
  const a = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 2), transform: [{ scale: 0.6 + v.value * 0.4 }] }));
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: on ? C.rouge : C.cherry }}>
      <Animated.View style={[{ position: 'absolute', left: -2, top: -2, width: size, height: size, borderRadius: size / 2, backgroundColor: C.rouge, alignItems: 'center', justifyContent: 'center' }, a]}>
        <Icon name="check" size={size * 0.62} weight={3} />
      </Animated.View>
    </View>
  );
}

/** One line of a list: an icon, words, and something on the right. */
export function Item({ icon, title, note, right, onPress, label, first }: { icon?: IconName; title: string; note?: string; right?: ReactNode; onPress?: () => void; label?: string; first?: boolean }) {
  const body = (
    <>
      {icon && <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: C.blush, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={20} color={C.burgundy} /></View>}
      <View style={{ flex: 1, gap: 1 }}>
        <T kind="strong" numberOfLines={2}>{title}</T>
        {note ? <T kind="small" numberOfLines={2}>{note}</T> : null}
      </View>
    </>
  );
  const box: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10, flex: 1 };
  return (
    <Row gap={12} style={first ? null : { borderTopWidth: 1, borderColor: C.line }}>
      {onPress ? <Press onPress={onPress} give={0.99} label={label ?? title} style={box}>{body}{right}</Press> : <><View style={box}>{body}</View>{right}</>}
    </Row>
  );
}

/* ---------- reading aids ---------- */

/** A plain bar. Always paired with the numbers in words. */
export function Meter({ value, max, color = C.rouge, track = C.blush, label, h = 10 }: { value: number; max: number; color?: string; track?: string; label: string; h?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const w = useSpringTo(pct);
  const a = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, w.value)) * 100}%` }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }} style={{ height: h, borderRadius: h / 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', backgroundColor: color, borderRadius: h / 2 }, a]} />
    </View>
  );
}

/** Progress in whole steps, such as five tasks or eight glasses. */
export const Steps = ({ value, max, color = C.burgundy, track = C.white, label, h = 10 }: { value: number; max: number; color?: string; track?: string; label: string; h?: number }) => (
  <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max, now: Math.min(max, value) }} style={{ flexDirection: 'row', gap: 4 }}>
    {Array.from({ length: max }, (_, i) => (
      <View key={i} style={{ flex: 1, height: h, borderRadius: h / 2, backgroundColor: track, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${Math.max(0, Math.min(1, value - i)) * 100}%`, backgroundColor: color }} />
      </View>
    ))}
  </View>
);

export const Empty = ({ title, body }: { title: string; body: string }) => (
  <Card fill={C.mist} pad={20} style={{ gap: 2 }}>
    <T kind="strong">{title}</T>
    <T kind="small">{body}</T>
  </Card>
);

export function Heading({ children, action, onAction }: { children: string; action?: string; onAction?: () => void }) {
  return (
    <Row between gap={12} style={{ marginTop: 28, marginBottom: 8, minHeight: 44 }}>
      <T kind="title" accessibilityRole="header" style={{ flex: 1 }}>{children}</T>
      {action && onAction ? <TextButton title={action} onPress={onAction} /> : null}
    </Row>
  );
}

/** Asks once more before something is gone for good. */
export function DeleteButton({ title = 'Delete', ask = 'Delete it for good?', onDelete }: { title?: string; ask?: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <TextButton title={title} color={C.soft} onPress={() => setSure(true)} />;
  return (
    <View style={{ gap: 10 }}>
      <T kind="strong">{ask}</T>
      <Row><Button small tone="soft" title="Keep" onPress={() => setSure(false)} style={{ flex: 1 }} /><Button small tone="dark" title="Delete" onPress={onDelete} style={{ flex: 1 }} /></Row>
    </View>
  );
}
