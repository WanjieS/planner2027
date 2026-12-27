import { type ReactNode, useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { type Move, stepPeriod } from './nav';
import { C, GUTTER } from './theme';

const FROM: Record<Move, number> = { forward: 28, back: -28, fade: 0, none: 0 };

/** One scrolling page. It arrives from the side you are heading to, and a sideways swipe moves through time. */
export function Page({ move, children }: { move: Move; children: ReactNode }) {
  const still = useReducedMotion();
  const v = useSharedValue(still || move === 'none' ? 1 : 0);
  const from = FROM[move];
  useEffect(() => {
    v.value = withTiming(1, { duration: 220 });
  }, [v]);
  const enter = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateX: (1 - v.value) * from }] }));
  const swipe = Gesture.Pan()
    .activeOffsetX([-28, 28])
    .failOffsetY([-14, 14])
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 80 || Math.abs(e.velocityX) > 700) runOnJS(stepPeriod)(e.translationX < 0 ? 1 : -1);
    });
  return (
    <GestureDetector gesture={swipe}>
      <View style={{ flex: 1, backgroundColor: C.white, overflow: 'hidden' }}>
        {/* Pink above the content, so pulling down never shows a white gap under the header. */}
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 48 }}>
          <View style={{ position: 'absolute', top: -600, left: 0, right: 0, height: 602, backgroundColor: C.pastel }} />
          <Animated.View style={[{ paddingHorizontal: GUTTER }, enter]}>{children}</Animated.View>
        </ScrollView>
      </View>
    </GestureDetector>
  );
}
