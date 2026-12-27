import { useState } from 'react';
import { Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { refreshReminders } from '../data/actions';
import { createPlanner, setBiometrics } from '../data/session';
import { saveSettings } from '../data/store';
import { DEFAULT_SETTINGS } from '../data/types';
import { parseAmount } from '../lib/finance';
import { keepOpen } from '../lib/hold';
import { weakPin } from '../lib/vault';
import { askToNotify } from '../platform/notify';
import { secrets } from '../platform/secrets';
import { Button, Field, T, TextButton, Toggle } from '../ui/kit';
import { C } from '../ui/theme';
import { PinPad } from './PinPad';

/** First run goes straight to choosing a PIN, because the PIN is what seals the database. */
export function ChoosePin() {
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState<string | null>(null);
  return (
    <ScrollView style={{ backgroundColor: C.canvas }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }}>
      {pin === null ? (
        <PinPad key="pin" title="Choose a Passcode" note="Six digits that lock your planner. Nobody can recover them for you." onFull={async (p) => {
          if (weakPin(p)) return 'That one is easy to guess. Try another.';
          setPin(p);
          return null;
        }} />
      ) : (
        <>
          <PinPad key="again" title="Enter it Again" note="Type the same six digits." onFull={async (p) => {
            if (p !== pin) return 'Those did not match. Try again.';
            try {
              await createPlanner(p);
              return null;
            } catch (e) {
              return e instanceof Error && /SQLCipher/.test(e.message) ? e.message : 'The planner could not be created. Is your phone storage full?';
            }
          }} />
          <TextButton color={C.soft} title="Choose a different one" onPress={() => setPin(null)} />
        </>
      )}
    </ScrollView>
  );
}

/** Asked once inside the new planner: name, goal, and the permissions worth having. */
export function Setup({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('500,000');
  const [bio, setBio] = useState(false);
  const [remind, setRemind] = useState(Platform.OS !== 'web');
  const [canBio, setCanBio] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (canBio === null) void secrets.biometricsReady().then((ok) => (setCanBio(ok), setBio(ok)));
  const target = parseAmount(goal);
  const finish = async () => {
    if (!target) return;
    if (bio) {
      try {
        await keepOpen(() => setBiometrics(true));
      } catch {
        setBio(false);
        return setProblem('Face ID or fingerprint could not be turned on. You can try again in Settings.');
      }
    }
    const allowed = remind && (await keepOpen(askToNotify));
    const { reminders } = DEFAULT_SETTINGS;
    await saveSettings({ name: name.trim(), savingsTarget: target, reminders: allowed ? reminders : { recap: false, connect: false, post: false, reading: false, vitamins: false, apply: false } });
    if (allowed) await refreshReminders();
    onDone();
  };
  return (
    <>
      <Field label="Your name" value={name} onChangeText={setName} maxLength={30} autoComplete="given-name" />
      <Field label="Savings goal for 2027, in KES" value={goal} onChangeText={setGoal} keyboardType="numbers-and-punctuation" />
      {canBio && <Toggle title="Open with Face ID or fingerprint" note="Your PIN always works too." value={bio} onChange={setBio} />}
      {Platform.OS !== 'web' && <Toggle title="Send me reminders" note="8:00 PM learning recap, LinkedIn, vitamins and applications to send. Each one can be changed later." value={remind} onChange={setRemind} />}
      {problem && <T kind="strong">{problem}</T>}
      <Button title="Done" disabled={!target} onPress={() => void finish()} />
    </>
  );
}
