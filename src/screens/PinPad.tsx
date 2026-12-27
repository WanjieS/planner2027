import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Bloom, Press, Row, T } from '../ui/kit';
import { C } from '../ui/theme';

/** Six buds that bloom as digits go in. `onFull` answers with an error to show, or null when it worked. */
export function PinPad({ title, note, onFull, wait = 0, dark }: { title: string; note?: string; onFull: (pin: string) => Promise<string | null>; wait?: number; dark?: boolean }) {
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
    // Let the sixth flower open before the slow key maths starts.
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
  const ink = dark ? C.blush : C.burgundy;
  const message = left > 0 ? `Too many tries. Wait ${left > 90_000 ? `${Math.ceil(left / 60_000)} minutes` : `${Math.ceil(left / 1000)} seconds`}.` : busy ? 'One moment...' : (error ?? note ?? ' ');
  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <T kind="title" color={ink} center>{title}</T>
      <Animated.View accessible accessibilityLabel={`${pin.length} of 6 digits entered`} style={[{ flexDirection: 'row', gap: 6 }, shake]}>
        {Array.from({ length: 6 }, (_, i) => <Bloom key={i} on={i < pin.length} size={34} />)}
      </Animated.View>
      <T kind="hand" color={ink} center accessibilityLiveRegion="polite" style={{ minHeight: 24 }}>{message}</T>
      <View style={{ gap: 10 }}>
        {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'back']].map((r, i) => (
          <Row key={i} gap={18}>
            {r.map((d, k) => d === '' ? <View key={k} style={{ width: 70 }} /> : (
              <Press key={k} label={d === 'back' ? 'Delete digit' : d} disabled={blocked} onPress={() => (d === 'back' ? setPin((p) => p.slice(0, -1)) : press(d))} style={{ width: 70, height: 58, alignItems: 'center', justifyContent: 'center' }}>
                <Svg width={70} height={58} viewBox="0 0 70 58" style={{ position: 'absolute', left: 0, top: 0 }}>
                  <Path d="M35 5Q62 3 65 28Q66 54 36 56Q6 56 5 31Q6 6 35 5Z" fill={C.ink} fillOpacity={0.25} transform="translate(0 2.5)" />
                  <Path d="M35 3Q62 1 65 26Q66 52 36 54Q6 54 5 29Q6 4 35 3Z" fill={d === 'back' ? C.pastel : C.cream} />
                </Svg>
                {d === 'back' ? <View><Svg width={24} height={20} viewBox="0 0 24 20"><Path d="M9 3H21V17H9L2 10ZM12 7L17 13M17 7L12 13" stroke={C.burgundy} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View> : <T kind="title" style={{ fontSize: 25, lineHeight: 32 }}>{d}</T>}
              </Press>
            ))}
          </Row>
        ))}
      </View>
    </View>
  );
}
