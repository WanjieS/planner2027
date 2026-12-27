import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { CourierPrime_700Bold } from '@expo-google-fonts/courier-prime/700Bold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import { PinyonScript_400Regular } from '@expo-google-fonts/pinyon-script/400Regular';

import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { catchUp, importMpesa } from './src/data/actions';
import { openPreview } from './src/data/preview';
import { lock, startSession, useSession } from './src/data/session';
import { saveSettings, settings, useSettings } from './src/data/store';
import { lockHeld } from './src/lib/hold';
import { onReminderTap } from './src/platform/notify';
import { guardScreen } from './src/platform/screen';
import { hasSms, listenForSms } from './src/platform/sms';
import { Lock } from './src/screens/Lock';
import { Shell } from './src/screens/Shell';
import { ChoosePin } from './src/screens/Setup';
import { Celebration } from './src/ui/Celebrate';
import { Icon } from './src/ui/Icon';
import { closeEntry } from './src/ui/entryStore';
import { go, resetNav } from './src/ui/nav';
import { C } from './src/ui/theme';

void SplashScreen.preventAutoHideAsync();

export default function App() {
  const [fonts, fontError] = useFonts({ BebasNeue_400Regular, CourierPrime_700Bold, InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic, PinyonScript_400Regular, DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold });
  const status = useSession((s) => s.status);
  const [away, setAway] = useState(false);
  const pasted = usePastedLink();
  const ready = (fonts || !!fontError) && status !== 'starting';

  useEffect(() => {
    // The browser has nothing to protect, so it opens on sample data. Phones start at the PIN.
    void (Platform.OS === 'web' ? openPreview() : startSession());
  }, []);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  useAutoLock(setAway);
  const { screenshots } = useSettings();
  // Even when screenshots are allowed, the PIN screen and the app switcher stay covered.
  const block = !(screenshots && status === 'open' && !away);
  useEffect(() => void guardScreen(block).catch(() => {}), [block]);
  useWhileOpen(status === 'open');
  useReminderTap(status === 'open');

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        {status === 'new' ? <ChoosePin /> : status === 'locked' ? <Lock /> : <Shell pasted={pasted.text} onPasteDone={pasted.clear} />}
        <Celebration />
        {away && <View style={[StyleSheet.absoluteFill, { backgroundColor: C.canvas, alignItems: 'center', justifyContent: 'center' }]}><Icon name="lock" size={30} color={C.red} weight={1.3} /></View>}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Covers the screen whenever BLOOM is not in front, and locks it after the chosen time away. */
function useAutoLock(setAway: (v: boolean) => void) {
  const left = useRef<number | null>(null);
  useEffect(() => {
    // The browser preview holds only sample data, so switching tabs should not lock it.
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => {
      const open = useSession.getState().status === 'open';
      if (state === 'active') {
        const gone = left.current === null ? 0 : Date.now() - left.current;
        left.current = null;
        if (open && gone > settings().lockAfterSec * 1000 && !lockHeld()) void lock();
        setAway(false);
        return;
      }
      setAway(open);
      if (state === 'background' && open) {
        left.current = Date.now();
        if (settings().lockAfterSec === 0 && !lockHeld()) void lock();
      }
    });
    return () => sub.remove();
  }, [setAway]);
}

/** Work that only makes sense with the ledger unlocked. */
function useWhileOpen(open: boolean) {
  const { smsImport } = useSettings();
  useEffect(() => {
    if (!open) return;
    resetNav();
    closeEntry();
    void catchUp();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && useSession.getState().status === 'open') void catchUp();
    });
    return () => sub.remove();
  }, [open]);
  useEffect(() => {
    if (!open || !smsImport) return;
    let stop: (() => void) | undefined;
    let over = false;
    void hasSms().then((ok) => {
      if (ok && !over) stop = listenForSms((m) => void importMpesa([m], 'sms').then(() => saveSettings({ smsSyncedAt: Date.now() })));
    });
    return () => {
      over = true;
      stop?.();
    };
  }, [open, smsImport]);
}

/** A tapped reminder waits for the PIN, then opens its page. It must run after the page is reset on unlock. */
function useReminderTap(open: boolean) {
  const [page, setPage] = useState<string | null>(null);
  useEffect(() => onReminderTap(setPage), []);
  useEffect(() => {
    if (!open || !page) return;
    if (page === 'opps') go('opps');
    setPage(null);
  }, [open, page]);
}

/**
 * bloom://mpesa?text=... lets an iPhone Shortcut hand over a message. Any app can open a link, so the
 * text only fills in the paste box: nothing is added until the owner has unlocked and pressed the button.
 */
function usePastedLink() {
  const url = Linking.useLinkingURL();
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    const { hostname, path, queryParams } = Linking.parse(url);
    const t = queryParams?.text;
    if ((hostname === 'mpesa' || path === 'mpesa') && typeof t === 'string') setText(t.slice(0, 5000));
  }, [url]);
  return { text, clear: () => setText(null) };
}
