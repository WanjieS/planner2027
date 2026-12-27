import { useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { refreshReminders } from '../data/actions';
import { seedSample } from '../data/sample';
import { createPlanner, setBiometrics } from '../data/session';
import { saveSettings } from '../data/store';
import { DEFAULT_SETTINGS } from '../data/types';
import { parseAmount } from '../lib/finance';
import { keepOpen } from '../lib/hold';
import { weakPin } from '../lib/vault';
import { askToNotify } from '../platform/notify';
import { secrets } from '../platform/secrets';
import { celebrate } from '../ui/Celebrate';
import { Desk } from '../ui/Desk';
import { Cut, Field, Ribbon, T, Tape, TextButton, Toggle } from '../ui/kit';
import { Sticker } from '../ui/stickers';
import { C } from '../ui/theme';
import { PinPad } from './PinPad';

/** First run: hello, choose a PIN, repeat it. The planner opens as soon as the PIN is set. */
export function Welcome() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<'hello' | 'pin' | 'again'>('hello');
  const [pin, setPin] = useState('');
  return (
    <Desk>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 18, paddingHorizontal: 22, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }}>
        {step === 'hello' ? (
          <>
            <View style={{ width: 300, height: 180 }}>
              <View style={{ position: 'absolute', left: 78, top: 14 }}><Sticker name="daisy" size={156} tilt={-8} /></View>
              <View style={{ position: 'absolute', left: 6, top: 56 }}><Sticker name="letter" size={96} tilt={-16} /></View>
              <View style={{ position: 'absolute', right: 2, top: 4 }}><Sticker name="star" size={74} tilt={14} /></View>
              <View style={{ position: 'absolute', right: 12, top: 88 }}><Sticker name="bear" size={92} tilt={8} /></View>
            </View>
            <T kind="display" color={C.pastel} center style={{ fontSize: 58, lineHeight: 64 }}>Bloom</T>
            <T kind="hand" color={C.butter} style={{ fontSize: 26, lineHeight: 28, marginTop: -18 }}>twenty twenty-seven</T>
            <Cut pad={20} seed={3} style={{ maxWidth: 380 }}>
              <Tape />
              <T center>Six parts of your life, from today to the whole year, in one planner that only you can open.</T>
            </Cut>
            <Ribbon title="Start my planner" onPress={() => setStep('pin')} />
            {Platform.OS === 'web' && <TextButton color={C.blush} title="Look around with sample data" onPress={() => void createPlanner('280427').then(seedSample)} />}
          </>
        ) : step === 'pin' ? (
          <PinPad key="pin" dark title="Choose a six-digit PIN" note="It is the only way in, so make it yours." onFull={async (p) => {
            if (weakPin(p)) return 'That one is easy to guess. Try another.';
            setPin(p);
            setStep('again');
            return null;
          }} />
        ) : (
          <>
            <PinPad key="again" dark title="Once more" note="Type the same PIN again." onFull={async (p) => {
              if (p !== pin) return 'Those did not match. Try again.';
              try {
                await createPlanner(p);
                return null;
              } catch (e) {
                return e instanceof Error && /SQLCipher/.test(e.message) ? e.message : 'The planner could not be created. Is your phone storage full?';
              }
            }} />
            <TextButton color={C.blush} title="Choose a different PIN" onPress={() => setStep('pin')} />
          </>
        )}
      </ScrollView>
    </Desk>
  );
}

/** Shown once inside the new planner: name, goal, and the permissions worth having. */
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
    await saveSettings({ name: name.trim(), savingsTarget: target, reminders: allowed ? reminders : { recap: false, connect: false, post: false, reading: false, vitamins: false } });
    if (allowed) await refreshReminders();
    onDone();
    celebrate('daisy', 'Your 2027 is planted!');
  };
  return (
    <>
      <Field label="What should BLOOM call you?" value={name} onChangeText={setName} maxLength={30} autoComplete="given-name" />
      <Field label="How much do you want to save in 2027, in KES?" value={goal} onChangeText={setGoal} keyboardType="numbers-and-punctuation" />
      {canBio && <Toggle title="Open with Face ID or fingerprint" note="Your PIN always works too." value={bio} onChange={setBio} />}
      {Platform.OS !== 'web' && <Toggle title="Send me reminders" note="8:00 PM learning recap, LinkedIn and vitamins. Each one can be changed later." value={remind} onChange={setRemind} />}
      {problem && <T kind="strong">{problem}</T>}
      <Ribbon title="Open my planner" disabled={!target} onPress={() => void finish()} />
    </>
  );
}
