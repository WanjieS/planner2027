import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Icon } from '../ui/Icon';
import { Press, Row, T } from '../ui/kit';
import { C } from '../ui/theme';

/** Six dots that fill as digits go in. `onFull` answers with an error to show, or null when it worked. */
export function PinPad({ title, note, onFull, wait = 0, onPaper }: { title: string; note?: string; onFull: (pin: string) => Promise<string | null>; wait?: number; onPaper?: boolean }) {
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
      <T kind="display" center>{title}</T>
      <T kind="small" color={C.burgundy} center accessibilityLiveRegion="polite" style={{ minHeight: 38 }}>{message}</T>
      <Animated.View accessible accessibilityLabel={`${pin.length} of 6 digits entered`} style={[{ flexDirection: 'row', gap: 16, marginBottom: 20 }, shake]}>
        {Array.from({ length: 6 }, (_, i) => <View key={i} style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: C.burgundy, backgroundColor: i < pin.length ? C.burgundy : 'transparent' }} />)}
      </Animated.View>
      <View style={{ gap: 10, alignSelf: 'stretch' }}>
        {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'back']].map((r, i) => (
          <Row key={i} gap={10}>
            {r.map((d, k) => d === '' ? <View key={k} style={{ flex: 1 }} /> : (
              <Press key={k} label={d === 'back' ? 'Delete digit' : d} disabled={blocked} hitSlop={0} onPress={() => (d === 'back' ? setPin((p) => p.slice(0, -1)) : press(d))} style={{ flex: 1, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: d === 'back' ? 'transparent' : onPaper ? C.blush : C.white }}>
                {d === 'back' ? <Icon name="delete" size={26} color={C.burgundy} /> : <T kind="display" style={{ letterSpacing: 0 }}>{d}</T>}
              </Press>
            ))}
          </Row>
        ))}
      </View>
    </View>
  );
}
