import { type ReactNode, useEffect } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Row, T } from './kit';
import { C, GUTTER } from './theme';

/** Every form opens in one of these, from the bottom edge. */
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
  const y = useSharedValue(still ? 0 : 60);
  useEffect(() => {
    y.value = withTiming(0, { duration: 240 });
  }, [y]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#291A1D80' }}>
      <Pressable accessibilityLabel="Dismiss" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <Animated.View accessibilityViewIsModal style={[{ maxHeight: '90%', width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden' }, a]}>
        <Row between style={{ paddingLeft: GUTTER, paddingRight: 10, paddingTop: 10, paddingBottom: 6 }}>
          <T kind="title" accessibilityRole="header" numberOfLines={2} style={{ flex: 1 }}>{title}</T>
          <IconButton name="x" label="Close" onPress={onClose} />
        </Row>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ padding: GUTTER, paddingTop: 6, paddingBottom: 24 + insets.bottom, gap: 16 }}>
          {children}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
