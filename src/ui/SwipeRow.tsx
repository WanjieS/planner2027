import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { T } from './kit';
import { C, SPRING } from './theme';

const REACH = 84;
type Side = { label: string; run: () => void; color: string };

/** Swipe right or left to act. Both actions are also offered to screen readers. */
export function SwipeRow({ right, left, label, children }: { right?: Side; left?: Side; label: string; children: ReactNode }) {
  const x = useSharedValue(0);
  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      const dx = e.translationX;
      const open = dx > 0 ? !!right : !!left;
      // Past the trigger point the row drags like elastic.
      const pull = Math.abs(dx) < REACH ? dx : Math.sign(dx) * (REACH + (Math.abs(dx) - REACH) * 0.25);
      x.value = open ? pull : dx * 0.08;
    })
    .onEnd(() => {
      if (x.value >= REACH && right) runOnJS(right.run)();
      else if (x.value <= -REACH && left) runOnJS(left.run)();
      x.value = withSpring(0, SPRING.bounce);
    });
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const showR = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [10, REACH], [0, 1], 'clamp') }));
  const showL = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-REACH, -10], [1, 0], 'clamp') }));
  const actions = [right, left].filter((s): s is Side => !!s);
  return (
    <View accessibilityLabel={label} accessibilityActions={actions.map((a) => ({ name: a.label, label: a.label }))} onAccessibilityAction={(e) => actions.find((a) => a.label === e.nativeEvent.actionName)?.run()}>
      {right && <Animated.View style={[{ position: 'absolute', left: 0, top: 3, bottom: 3, right: 0, borderRadius: 10, backgroundColor: right.color, justifyContent: 'center', paddingLeft: 12 }, showR]}><T kind="strong" color={C.burgundy}>{right.label}</T></Animated.View>}
      {left && <Animated.View style={[{ position: 'absolute', left: 0, top: 3, bottom: 3, right: 0, borderRadius: 10, backgroundColor: left.color, justifyContent: 'center', alignItems: 'flex-end', paddingRight: 12 }, showL]}><T kind="strong" color={C.burgundy}>{left.label}</T></Animated.View>}
      <GestureDetector gesture={pan}><Animated.View style={row}>{children}</Animated.View></GestureDetector>
    </View>
  );
}
