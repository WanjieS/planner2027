import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { cue } from '../platform/feedback';
import { Icon } from '../ui/Icon';
import { Row, T } from '../ui/kit';
import { C, F, QUICK } from '../ui/theme';

/** Six dots that fill as digits go in. `onFull` answers with an error to show, or null when it worked. */
export function PinPad({ title, note, onFull, wait = 0 }: { title: string; note?: string; onFull: (pin: string) => Promise<string | null>; wait?: number }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(wait);
  const x = useSharedValue(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  useEffect(() => {
    setLeft(wait);
    if (wait <= 0) return;
    const end = Date.now() + wait;
    const t = setInterval(() => {
      const ms = Math.max(0, end - Date.now());
      setLeft(ms);
      if (!ms) clearInterval(t);
    }, 500);
    return () => clearInterval(t);
  }, [wait]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const blocked = busy || left > 0;

  const press = (d: string) => {
    if (blocked || pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length < 6) return;
    setBusy(true);
    // Let the sixth dot fill before the slow key maths starts.
    setTimeout(() => {
      void onFull(next).then((problem) => {
        if (!alive.current) return;
        setBusy(false);
        setPin('');
        setError(problem);
        if (problem) x.value = withSequence(...[10, -9, 7, -5, 0].map((v) => withTiming(v, { duration: 60 })));
      });
    }, 180);
  };
  const message = left > 0 ? `Too many tries. Wait ${left > 90_000 ? `${Math.ceil(left / 60_000)} minutes` : `${Math.ceil(left / 1000)} seconds`}.` : busy ? 'One moment...' : (error ?? note ?? ' ');
  return (
    <View style={{ alignItems: 'center', gap: 16, width: '100%', maxWidth: 340, alignSelf: 'center' }}>
      <T kind="head" center>{title}</T>
      <T kind="small" center accessibilityLiveRegion="polite" style={{ minHeight: 38, marginTop: -8 }}>{message}</T>
      <Animated.View accessible accessibilityLabel={`${pin.length} of 6 digits entered`} style={[{ flexDirection: 'row', gap: 18, marginBottom: 18 }, shake]}>
        {Array.from({ length: 6 }, (_, i) => <View key={i} style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 1.5, borderColor: i < pin.length ? C.wine : C.stone, backgroundColor: i < pin.length ? C.wine : 'transparent' }} />)}
      </Animated.View>
      <View style={{ gap: 14 }}>
        {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'back']].map((r, i) => (
          <Row key={i} gap={22}>
            {r.map((d, k) => d === '' ? <View key={k} style={{ width: KEY }} /> : (
              <Key key={k} d={d} disabled={blocked} onPress={() => (d === 'back' ? setPin((p) => p.slice(0, -1)) : press(d))} />
            ))}
          </Row>
        ))}
      </View>
    </View>
  );
}

const KEY = 74;

/** A cream circle that deepens under the finger. */
function Key({ d, disabled, onPress }: { d: string; disabled: boolean; onPress: () => void }) {
  const v = useSharedValue(0);
  const back = d === 'back';
  const glow = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(v.value, [0, 1], [back ? 'rgba(228,212,186,0)' : C.card, C.tan]), borderColor: interpolateColor(v.value, [0, 1], [back ? 'rgba(228,212,186,0)' : C.card, C.red]) }));
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={back ? 'Delete digit' : d} disabled={disabled} style={disabled ? { opacity: 0.45 } : null}
      onPressIn={() => (v.value = withTiming(1, { duration: 90 }))} onPressOut={() => (v.value = withTiming(0, QUICK))} onPress={() => (cue('tap'), onPress())}
    >
      <Animated.View style={[{ width: KEY, height: KEY, borderRadius: KEY / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, glow]}>
        {back ? <Icon name="delete" size={22} color={C.soft} weight={1.4} /> : <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.serif, fontSize: 34, lineHeight: 40, color: C.ink, fontVariant: ['lining-nums'] }}>{d}</Text>}
      </Animated.View>
    </Pressable>
  );
}
