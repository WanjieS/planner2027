import { type ReactNode, useEffect } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Press, Row, T } from './kit';
import { C, SPRING } from './theme';

/** A sheet of paper that slides out of the envelope. Used for every form. */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{open && <Body title={title} onClose={onClose}>{children}</Body>}</SafeAreaProvider>
    </Modal>
  );
}

function Body({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const y = useSharedValue(still ? 0 : 420);
  useEffect(() => {
    y.value = withSpring(0, SPRING.settle);
  }, [y]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#291A1D99' }}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <Animated.View accessibilityViewIsModal style={[{ maxHeight: '90%', width: '100%', maxWidth: 560, alignSelf: 'center' }, a]}>
        <Svg width="100%" height={20} viewBox="0 0 360 20" preserveAspectRatio="none" style={{ marginBottom: -1 }}>
          <Path d="M0 20V12Q15 0 30 12T60 12T90 12T120 12T150 12T180 12T210 12T240 12T270 12T300 12T330 12T360 12V20Z" fill={C.pastel} />
        </Svg>
        <View style={{ backgroundColor: C.pastel, paddingHorizontal: 20, paddingBottom: 12 }}>
          <Row between>
            <T kind="title" accessibilityRole="header" style={{ flex: 1 }}>{title}</T>
            <Press onPress={onClose} label="Close" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={22} height={22}><Path d="M4 4Q11 10 18 18M18 4Q12 11 4 18" stroke={C.burgundy} strokeWidth={3} strokeLinecap="round" fill="none" /></Svg>
            </Press>
          </Row>
        </View>
        {/* Fills the gap a bouncy spring would show under the sheet. */}
        <View style={{ position: 'absolute', bottom: -60, left: 0, right: 0, height: 62, backgroundColor: C.linen }} />
        <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: C.linen, flexGrow: 0 }} contentContainerStyle={{ padding: 20, paddingBottom: 24 + insets.bottom, gap: 16 }}>
          {children}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
