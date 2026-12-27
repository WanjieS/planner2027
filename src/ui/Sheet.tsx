import { BlurView } from 'expo-blur';
import { type ReactNode, useEffect } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Row, T } from './kit';
import { useLayout } from './layout';
import { C, GUTTER, SLOW } from './theme';

/** Every form opens in one of these: a frosted ivory page that rises from the bottom edge, or sits in the middle of a tablet. */
export function Sheet({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{open && <Body title={title} onClose={onClose} footer={footer}>{children}</Body>}</SafeAreaProvider>
    </Modal>
  );
}

function Body({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const { tablet } = useLayout();
  const y = useSharedValue(still ? 0 : 90);
  useEffect(() => {
    y.value = withTiming(0, SLOW);
  }, [y]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  // Android cannot blur what lies behind a modal, so the page there is nearly solid instead.
  const frosted = Platform.OS !== 'android';
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: tablet ? 'center' : 'flex-end', backgroundColor: 'rgba(30,25,22,0.28)' }}>
      <Pressable accessibilityLabel="Dismiss" onPress={onClose} style={StyleSheet.absoluteFill} />
      <Animated.View accessibilityViewIsModal style={[{ maxHeight: tablet ? '86%' : '91%', width: '100%', maxWidth: 600, alignSelf: 'center', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' }, tablet && { borderRadius: 24 }, a]}>
        {frosted && <BlurView intensity={28} tint="light" style={StyleSheet.absoluteFill} />}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: frosted ? 'rgba(247,243,238,0.88)' : 'rgba(247,243,238,0.985)' }]} />
        {!tablet && <View style={{ width: 34, height: 3, borderRadius: 2, backgroundColor: '#D8CFC3', alignSelf: 'center', marginTop: 9 }} />}
        <Row between style={{ paddingLeft: GUTTER, paddingRight: 10, paddingTop: tablet ? 16 : 6, paddingBottom: 6 }}>
          <T kind="title" accessibilityRole="header" numberOfLines={2} style={{ flex: 1, fontSize: 25, lineHeight: 30 }}>{title}</T>
          <IconButton name="x" label="Close" onPress={onClose} />
        </Row>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: GUTTER, paddingTop: 6, paddingBottom: footer ? 16 : 24 + (tablet ? 0 : insets.bottom), gap: 18 }}>
          {children}
        </ScrollView>
        {footer && <View style={{ paddingHorizontal: GUTTER, paddingTop: 12, paddingBottom: 14 + (tablet ? 0 : insets.bottom), borderTopWidth: 1, borderColor: C.line }}>{footer}</View>}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
