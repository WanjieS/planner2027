import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, Text, TextInput, type TextInputProps, type TextProps, type TextStyle, View, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { cue } from '../platform/feedback';
import { Icon, type IconName } from './Icon';
import { C, EASE, F, QUICK, RADIUS, SLOW } from './theme';

/* ---------- words ---------- */

const TYPE = {
  /** The one large figure at the top of a page. */
  hero: { fontFamily: F.serif, fontSize: 60, lineHeight: 64, letterSpacing: -1.5, color: C.ink, fontVariant: ['lining-nums'] },
  display: { fontFamily: F.serif, fontSize: 34, lineHeight: 38, letterSpacing: -0.7, color: C.ink, fontVariant: ['lining-nums'] },
  /** Names of things and figures inside panels. */
  title: { fontFamily: F.serif, fontSize: 24, lineHeight: 28, letterSpacing: -0.3, color: C.ink, fontVariant: ['lining-nums'] },
  /** Section headlines. */
  head: { fontFamily: F.head, fontSize: 29, lineHeight: 32, letterSpacing: 0.1, color: C.ink },
  quote: { fontFamily: F.serifItalic, fontSize: 21, lineHeight: 27, color: C.ink },
  body: { fontFamily: F.body, fontSize: 14, lineHeight: 21, color: C.ink },
  strong: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.ink },
  small: { fontFamily: F.body, fontSize: 13, lineHeight: 18, color: C.soft },
  micro: { fontFamily: F.type, fontSize: 11, lineHeight: 15, letterSpacing: 0.2, textTransform: 'uppercase', color: C.stone },
} satisfies Record<string, TextStyle>;

export function T({ kind = 'body', color, center, style, ...rest }: TextProps & { kind?: keyof typeof TYPE; color?: string; center?: boolean }) {
  return <Text maxFontSizeMultiplier={1.4} {...rest} style={[TYPE[kind], color ? { color } : null, center ? { textAlign: 'center' } : null, style]} />;
}

/** A number that eases to its target, or jumps there when the phone asks for less motion. */
export function useEaseTo(target: number, config: { duration: number; easing: typeof EASE } = QUICK) {
  const v = useSharedValue(target);
  const still = useReducedMotion();
  useEffect(() => {
    v.value = still ? target : withTiming(target, config);
  }, [target, still, config, v]);
  return v;
}

/** Steps a headline down when it is longer than its box usually holds. Phones then fine-tune the fit. */
export const fitSize = (text: string, size: number, fits: number) => {
  const fontSize = Math.max(size * 0.55, Math.min(size, (size * fits) / Math.max(1, text.length)));
  return { fontSize, lineHeight: Math.round(fontSize * 1.15), letterSpacing: fontSize * -0.02 };
};

/** A page's name, half in tall serif capitals and half in red script. It shrinks to the room it has. */
export function Masthead({ lead, script, size = 40, room, center, color = C.ink, ink = C.red }: { lead: string; script?: string; size?: number; /** Points across. */ room: number; center?: boolean; color?: string; ink?: string }) {
  const wide = lead.length * 0.56 + (script ? 0.85 + script.length * 0.58 : 0);
  const s = Math.min(size, room / wide);
  return (
    <Text accessibilityRole="header" accessibilityLabel={script ? `${lead} ${script}` : lead} numberOfLines={1} maxFontSizeMultiplier={1} style={{ fontFamily: F.serif, fontSize: s, lineHeight: s * 1.32, letterSpacing: s * -0.025, color, textAlign: center ? 'center' : 'left' }}>
      {lead.toUpperCase()}{script ? <>, <Text style={{ fontFamily: F.script, fontSize: s * 1.12, letterSpacing: 0, color: ink }}>{script}{'\u00a0'}</Text></> : null}
    </Text>
  );
}

/** A headline whose second half turns red. */
export function Headline({ children, size = 34, center }: { children: string; size?: number; center?: boolean }) {
  const words = children.split(' ');
  const cut = Math.ceil(words.length / 2);
  return <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.head, fontSize: size, lineHeight: size * 1.02, color: C.ink, textAlign: center ? 'center' : 'left' }}>{words.slice(0, cut).join(' ')} <Text style={{ color: C.red }}>{words.slice(cut).join(' ')}</Text></Text>;
}

/* ---------- layout ---------- */

export const Row = ({ gap = 8, style, children, wrap, between }: { gap?: number; style?: StyleProp<ViewStyle>; children: ReactNode; wrap?: boolean; between?: boolean }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, wrap && { flexWrap: 'wrap' }, between && { justifyContent: 'space-between' }, style]}>{children}</View>
);

/** A cream panel with soft corners. Its edge shows only when it means something. */
export const Card = ({ fill = C.card, pad = 18, style, children }: { fill?: string; pad?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) => (
  <View style={[{ backgroundColor: fill, padding: pad, borderRadius: RADIUS, borderWidth: 1.5, borderColor: fill === C.parchment ? C.line : fill }, style]}>{children}</View>
);

export const Rule = ({ style }: { style?: StyleProp<ViewStyle> }) => <View style={[{ height: 1, backgroundColor: C.line }, style]} />;

/** The opening of a page: what is being measured, the number, and what to do about it. */
export function Hero({ label, value, note, children }: { label: string; value: string; note?: string; children?: ReactNode }) {
  return (
    <View style={{ paddingTop: 18, paddingBottom: 6 }}>
      <T kind="micro">{label}</T>
      <T kind="hero" adjustsFontSizeToFit numberOfLines={1} style={[fitSize(value, 62, 12), { marginTop: 2 }]}>{value}</T>
      {note ? <T kind="small" style={{ marginTop: 2 }}>{note}</T> : null}
      {children ? <View style={{ marginTop: 18, gap: 14, maxWidth: 596 }}>{children}</View> : null}
    </View>
  );
}

/* ---------- things you press ---------- */

const PRESS = { duration: 140, easing: EASE };
const APress = Animated.createAnimatedComponent(Pressable);

/** Everything tappable goes through here: the same small give, the same quiet touch, a 44 pt target. */
export function Press({ onPress, label, style, children, quiet, give = 0.98, ...rest }: Omit<PressableProps, 'style' | 'children'> & { label?: string; style?: StyleProp<ViewStyle>; children: ReactNode; quiet?: boolean; give?: number }) {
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
        if (!still) s.value = withTiming(give, PRESS);
      }}
      onPressOut={() => {
        s.value = withTiming(1, QUICK);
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
  main: { bg: C.wine, fg: C.ivory, edge: C.wine },
  light: { bg: C.parchment, fg: C.wine, edge: C.line },
  danger: { bg: C.red, fg: C.ivory, edge: C.red },
} as const;

export function Button({ title, label = title, onPress, disabled, tone = 'main', icon, small, style }: { title: string; label?: string; onPress: () => void; disabled?: boolean; tone?: keyof typeof TONE; icon?: IconName; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const { bg, fg, edge } = TONE[tone];
  return (
    <Press onPress={onPress} disabled={disabled} label={label} style={[{ minHeight: small ? 44 : 50, minWidth: 50, paddingHorizontal: small ? 18 : 22, borderRadius: 25, backgroundColor: bg, borderWidth: 1, borderColor: edge, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, style]}>
      {icon && <Icon name={icon} size={16} color={fg} weight={1.6} />}
      {title ? <Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={{ fontFamily: F.medium, fontSize: 14, letterSpacing: 0.1, color: fg }}>{title}</Text> : null}
    </Press>
  );
}

export const TextButton = ({ title, onPress, color = C.ink, disabled }: { title: string; onPress: () => void; color?: string; disabled?: boolean }) => (
  <Press onPress={onPress} label={title} disabled={disabled} style={{ minHeight: 44, justifyContent: 'center' }}>
    <T kind="strong" color={color} style={{ fontSize: 13, textDecorationLine: 'underline', textDecorationColor: C.red }}>{title}</T>
  </Press>
);

export const IconButton = ({ name, label, onPress, color = C.ink, edge, size = 20 }: { name: IconName; label: string; onPress: () => void; color?: string; edge?: boolean; size?: number }) => (
  <Press onPress={onPress} label={label} hitSlop={2} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
    <View style={edge ? { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' } : null}><Icon name={name} size={size} color={color} weight={1.5} /></View>
  </Press>
);

export const Chip = ({ title, on, onPress, dot }: { title: string; on?: boolean; onPress?: () => void; dot?: string }) => (
  <Press onPress={onPress} disabled={!onPress} label={title} accessibilityState={{ selected: !!on }} hitSlop={4} style={{ minHeight: 36, paddingHorizontal: 15, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: on ? C.wine : C.line, backgroundColor: on ? C.wine : C.parchment, opacity: 1 }}>
    {dot && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot, borderWidth: on ? 1 : 0, borderColor: C.ivory }} />}
    <T kind="small" color={on ? C.ivory : C.ink}>{title}</T>
  </Press>
);

/** A small label that only informs. */
export const Tag = ({ title, dot }: { title: string; dot?: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: C.line, backgroundColor: C.parchment, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 11 }}>
    {dot && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />}
    <T kind="small" style={{ fontSize: 11.5, lineHeight: 15 }}>{title}</T>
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
  const x = useEaseTo(value ? 1 : 0);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 18 }] }));
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(x.value, [0, 1], [C.track, C.wine]) }));
  return (
    <Press onPress={() => onChange(!value)} label={title} accessibilityRole="switch" accessibilityState={{ checked: value }} give={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingVertical: 6 }}>
      <View style={{ flex: 1, gap: 1 }}>
        <T kind="strong">{title}</T>
        {note ? <T kind="small">{note}</T> : null}
      </View>
      <Animated.View style={[{ width: 46, height: 28, borderRadius: 14, padding: 3 }, track]}>
        <Animated.View style={[{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.ivory }, knob]} />
      </Animated.View>
    </Press>
  );
}

export function Field({ label, hint, style, ...rest }: TextInputProps & { label: string; hint?: string }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T kind="micro">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#7A6554"
        maxFontSizeMultiplier={1.35}
        {...rest}
        onFocus={(e) => (setFocus(true), rest.onFocus?.(e))}
        onBlur={(e) => (setFocus(false), rest.onBlur?.(e))}
        style={[{ fontFamily: F.body, fontSize: 15, color: C.ink, minHeight: 48, paddingVertical: 10, paddingHorizontal: 15, backgroundColor: C.parchment, borderWidth: 1, borderColor: focus ? C.red : C.line, borderRadius: 14, outlineWidth: 0, outlineStyle: 'solid' }, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }, style]}
      />
      {hint ? <T kind="small">{hint}</T> : null}
    </View>
  );
}

/** A fine circle that fills with ink. */
export function Check({ on, size = 22, color = C.wine }: { on: boolean; size?: number; color?: string }) {
  const v = useEaseTo(on ? 1 : 0);
  const fill = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.7 + v.value * 0.3 }] }));
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: on ? color : C.faint }}>
      <Animated.View style={[{ position: 'absolute', left: -1, top: -1, width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }, fill]}>
        <Icon name="check" size={size * 0.56} color={C.ivory} weight={2.2} />
      </Animated.View>
    </View>
  );
}

/** Words that fade back and are struck through once they are done. */
export function Struck({ done, children, lines = 3, style }: { done: boolean; children: string; lines?: number; style?: StyleProp<TextStyle> }) {
  const v = useEaseTo(done ? 1 : 0, SLOW);
  const ink = useAnimatedStyle(() => ({ color: interpolateColor(v.value, [0, 1], [C.ink, C.stone]) }));
  return <Animated.Text maxFontSizeMultiplier={1.4} numberOfLines={lines} style={[TYPE.strong, { textDecorationLine: done ? 'line-through' : 'none', textDecorationColor: C.stone }, style, ink]}>{children}</Animated.Text>;
}

/** The tick box in front of a line, with a full-size target around a small circle. */
export const Tick = ({ on, label, onPress, color }: { on: boolean; label: string; onPress: () => void; color?: string }) => (
  <Press quiet onPress={onPress} label={label} accessibilityRole="checkbox" accessibilityState={{ checked: on }} hitSlop={0} style={{ width: 44, height: 44, marginLeft: -11, alignItems: 'center', justifyContent: 'center' }}><Check on={on} color={color} /></Press>
);

/** One line of a list: an icon, words, and something on the right. */
export function Item({ icon, title, note, right, onPress, label, first }: { icon?: IconName; title: string; note?: string; right?: ReactNode; onPress?: () => void; label?: string; first?: boolean }) {
  const body = (
    <>
      {icon && <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.wine, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={17} color={C.ivory} weight={1.5} /></View>}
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
export function Meter({ value, max, color = C.wine, track = C.bone, label, h = 10 }: { value: number; max: number; color?: string; track?: string; label: string; h?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const w = useEaseTo(pct, SLOW);
  const a = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, w.value)) * 100}%` }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }} style={{ height: h, borderRadius: h / 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', backgroundColor: color, borderRadius: h / 2 }, a]} />
    </View>
  );
}

/** Progress in whole steps, such as five tasks or eight glasses. */
export const Steps = ({ value, max, color = C.wine, track = C.bone, label, h = 10 }: { value: number; max: number; color?: string; track?: string; label: string; h?: number }) => (
  <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max, now: Math.min(max, value) }} style={{ flexDirection: 'row', gap: 5 }}>
    {Array.from({ length: max }, (_, i) => (
      <View key={i} style={{ flex: 1, height: h, borderRadius: h / 2, backgroundColor: track, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${Math.max(0, Math.min(1, value - i)) * 100}%`, backgroundColor: color }} />
      </View>
    ))}
  </View>
);

export const Empty = ({ title, body }: { title: string; body: string }) => (
  <Card fill={C.parchment} pad={20} style={{ gap: 2 }}>
    <T kind="title">{title}</T>
    <T kind="small">{body}</T>
  </Card>
);

export function Heading({ children, action, onAction }: { children: string; action?: string; onAction?: () => void }) {
  return (
    <Row between gap={12} style={{ marginTop: 30, marginBottom: 8, minHeight: 44 }}>
      <T kind="head" accessibilityRole="header" style={{ flex: 1 }}>{children}</T>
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
      <Row><Button small tone="light" title="Keep" onPress={() => setSure(false)} style={{ flex: 1 }} /><Button small tone="danger" title="Delete" onPress={onDelete} style={{ flex: 1 }} /></Row>
    </View>
  );
}
