import * as ScreenCapture from 'expo-screen-capture';
import { Platform } from 'react-native';

const KEY = 'bloom';

/** Android: `block` stops screenshots and hides BLOOM in recents. iPhone always blurs the app-switcher card. */
export async function guardScreen(block: boolean) {
  if (Platform.OS === 'ios') await ScreenCapture.enableAppSwitcherProtectionAsync(0.9);
  else if (Platform.OS === 'android') await (block ? ScreenCapture.preventScreenCaptureAsync(KEY) : ScreenCapture.allowScreenCaptureAsync(KEY));
}
