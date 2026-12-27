import { type ReactNode, useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { type Move, stepPeriod } from './nav';
import { GUTTER, SLOW } from './theme';

const FROM: Record<Move, number> = { forward: 26, back: -26, fade: 0, none: 0 };

/** One scrolling page. It arrives from the side you are heading to, and a sideways swipe moves through time. */
export function Page({ move, swipe, late, children }: { move: Move; swipe?: boolean; /** Waits for a folder to unfold first. */ late?: boolean; children: ReactNode }) {
  const still = useReducedMotion();
  const v = useSharedValue(still || move === 'none' ? 1 : 0);
  const from = FROM[move];
  useEffect(() => {
    v.value = withDelay(late && !still ? 160 : 0, withTiming(1, SLOW));
  }, [v, late, still]);
  const enter = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateX: (1 - v.value) * from }, { translateY: from ? 0 : (1 - v.value) * 14 }] }));
  const pan = Gesture.Pan()
    .enabled(!!swipe)
    .activeOffsetX([-28, 28])
    .failOffsetY([-14, 14])
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 80 || Math.abs(e.velocityX) > 700) runOnJS(stepPeriod)(e.translationX < 0 ? 1 : -1);
    });
  return (
    <GestureDetector gesture={pan}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 56 }}>
          <Animated.View style={[{ paddingHorizontal: GUTTER }, enter]}>{children}</Animated.View>
        </ScrollView>
      </View>
    </GestureDetector>
  );
}
