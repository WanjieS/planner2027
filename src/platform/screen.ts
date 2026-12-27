import * as ScreenCapture from 'expo-screen-capture';
import { Platform } from 'react-native';

/** Android: hides BLOOM in recents and blocks screenshots. iPhone: blurs the app-switcher card. */
export async function guardScreen() {
  if (Platform.OS === 'ios') await ScreenCapture.enableAppSwitcherProtectionAsync(0.9);
  else if (Platform.OS === 'android') await ScreenCapture.preventScreenCaptureAsync('bloom');
}
