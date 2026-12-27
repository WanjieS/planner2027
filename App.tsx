import { Caprasimo_400Regular } from '@expo-google-fonts/caprasimo/400Regular';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';

import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { catchUp, importMpesa } from './src/data/actions';
import { lock, startSession, useSession } from './src/data/session';
import { saveSettings, settings, useSettings } from './src/data/store';
import { lockHeld } from './src/lib/hold';
import { guardScreen } from './src/platform/screen';
import { hasSms, listenForSms } from './src/platform/sms';
import { Lock } from './src/screens/Lock';
import { Matrix } from './src/screens/Matrix';
import { Welcome } from './src/screens/Welcome';
import { Celebration } from './src/ui/Celebrate';
import { Desk } from './src/ui/Desk';
import { resetNav } from './src/ui/nav';
import { Sticker } from './src/ui/stickers';

void SplashScreen.preventAutoHideAsync();

export default function App() {
  const [fonts, fontError] = useFonts({ Caprasimo_400Regular, Figtree_400Regular, Figtree_500Medium, Figtree_700Bold, Gaegu_700Bold: require('./assets/fonts/Gaegu-Bold-Latin.ttf') });
  const status = useSession((s) => s.status);
  const [away, setAway] = useState(false);
  const pasted = usePastedLink();
  const ready = (fonts || !!fontError) && status !== 'starting';

  useEffect(() => {
    void guardScreen().catch(() => {});
    void startSession();
  }, []);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  useAutoLock(setAway);
  useWhileOpen(status === 'open');

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        {status === 'new' ? <Welcome /> : status === 'locked' ? <Lock /> : <Matrix pasted={pasted.text} onPasteDone={pasted.clear} />}
        <Celebration />
        {away && <View style={StyleSheet.absoluteFill}><Desk><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Sticker name="lock" size={120} /></View></Desk></View>}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Covers the screen whenever BLOOM is not in front, and locks it after the chosen time away. */
function useAutoLock(setAway: (v: boolean) => void) {
  const left = useRef<number | null>(null);
  useEffect(() => {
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
