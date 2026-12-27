import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { settings } from '../data/store';

const FILES = {
  tap: require('../../assets/sounds/tap.wav'),
  done: require('../../assets/sounds/done.wav'),
  slap: require('../../assets/sounds/slap.wav'),
  page: require('../../assets/sounds/page.wav'),
} as const;
export type Cue = keyof typeof FILES;

const players: Partial<Record<Cue, AudioPlayer>> = {};
let ready = false;

/** One call for sound and touch together. Never throws: a missing speaker must not break a tap. */
export function cue(name: Cue) {
  const s = settings();
  if (s.haptics && Platform.OS !== 'web') {
    const touch = {
      tap: () => Haptics.selectionAsync(),
      page: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
      done: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
      slap: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
    }[name];
    touch().catch(() => {});
  }
  if (!s.sound) return;
  try {
    if (!ready) {
      ready = true;
      // Respect the silent switch, and play over the user's music instead of stopping it.
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    }
    const p = (players[name] ??= createAudioPlayer(FILES[name]));
    p.volume = 0.5;
    void p.seekTo(0).then(() => p.play(), () => {});
  } catch {
    // Sound is decoration.
  }
}
