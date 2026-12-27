import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { eraseEverything, unlockWithBiometrics, unlockWithPin, vault } from '../data/session';
import { Button, Row, T, TextButton } from '../ui/kit';
import { Sheet } from '../ui/Sheet';
import { C } from '../ui/theme';
import { PinPad } from './PinPad';

const BROKEN = 'Your planner could not be opened. Close BLOOM fully and try again.';

export function Lock() {
  const insets = useSafeAreaInsets();
  const [wait, setWait] = useState(0);
  const [bio, setBio] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [sure, setSure] = useState(false);
  const asked = useRef(false);

  const tryBio = useCallback(async () => {
    try {
      await unlockWithBiometrics();
    } catch {
      setProblem(BROKEN);
    }
  }, []);

  useEffect(() => {
    void vault.waitMs().then(setWait);
    void vault.biometricsOn().then((on) => {
      setBio(on);
      const ask = () => {
        if (!on || asked.current || AppState.currentState !== 'active') return;
        asked.current = true; // Ask once by itself. After a cancel, only the button asks again.
        void tryBio();
      };
      ask();
      sub = AppState.addEventListener('change', ask);
    });
    let sub: { remove(): void } | undefined;
    return () => sub?.remove();
  }, [tryBio]);

  const check = async (pin: string) => {
    try {
      const r = await unlockWithPin(pin);
      if (r.ok) return null;
      setWait(r.waitMs);
      return 'That is not it. Try again.';
    } catch {
      return BROKEN;
    }
  };

  return (
    <>
      <ScrollView style={{ backgroundColor: C.pastel }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingHorizontal: 20 }}>
        <PinPad title="Enter your PIN" note={problem ?? (Platform.OS === 'web' ? 'The preview PIN is 280427, or reload the page.' : undefined)} onFull={check} wait={wait} />
        <Row gap={18}>
          {bio && <TextButton color={C.burgundy} title="Use Face ID or fingerprint" onPress={() => void tryBio()} />}
          <TextButton color={C.burgundy} title="Forgot PIN?" onPress={() => setForgot(true)} />
        </Row>
      </ScrollView>
      <Sheet open={forgot} title="Forgot your PIN?" onClose={() => (setForgot(false), setSure(false))}>
        <T>{bio ? 'Open BLOOM with Face ID or fingerprint, then set a new PIN in Settings after confirming the old one.' : 'Nobody can recover your PIN, not even the people who made BLOOM.'}</T>
        <T>The only other way in is to erase this planner and start again. If you have a backup file and its passphrase, you can restore it afterwards.</T>
        <View>{sure ? <><T kind="strong">Everything on this phone will be gone. Are you sure?</T><Row between><Button small tone="soft" title="Keep it" onPress={() => (setForgot(false), setSure(false))} /><TextButton title="Yes, erase it all" onPress={() => void eraseEverything()} /></Row></> : <TextButton title="Erase and start again" onPress={() => setSure(true)} />}</View>
      </Sheet>
    </>
  );
}
