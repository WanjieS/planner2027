import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { settings } from '../data/store';

const TOUCH = {
  tap: () => Haptics.selectionAsync(),
  done: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
} as const;
export type Cue = keyof typeof TOUCH;

/** A small touch under the finger. The planner makes no sounds of its own. */
export function cue(name: Cue) {
  if (Platform.OS !== 'web' && settings().haptics) TOUCH[name]().catch(() => {});
}
