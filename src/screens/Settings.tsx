import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { refreshReminders, syncHealth, syncSms } from '../data/actions';
import { changePin, eraseEverything, lock, setBiometrics, vault } from '../data/session';
import { reloadStore, saveSettings, useSettings } from '../data/store';
import type { Settings as S } from '../data/types';
import { keepOpen } from '../lib/hold';
import { dayKey } from '../lib/time';
import { weakPin } from '../lib/vault';
import { getAiKey, setAiKey } from '../platform/ai';
import { canBackUp, pickBackup, restoreBackup, shareBackup } from '../platform/files';
import { health } from '../platform/health';
import { askToNotify } from '../platform/notify';
import { secrets } from '../platform/secrets';
import { askForSms, smsSupported } from '../platform/sms';
import { hourName } from '../pillars/Opportunities';
import { Button, Choice, Field, Masthead, Row, Rule, T, TextButton, Toggle } from '../ui/kit';
import { Split, useLayout } from '../ui/layout';
import { Sheet } from '../ui/Sheet';
import { C } from '../ui/theme';
import { Connections } from './Connections';
import { PinPad } from './PinPad';

type Page = 'pin' | 'backup' | 'restore' | 'erase';
const TITLE: Record<Page, string> = { pin: 'Change PIN', backup: 'Back up', restore: 'Restore', erase: 'Erase everything' };

export function SettingsPage() {
  const [page, setPage] = useState<Page | null>(null);
  const home = () => setPage(null);
  const { tablet, page: wide } = useLayout();
  return (
    <View style={{ paddingTop: 26, gap: 18 }}>
      <View><T kind="micro">Your planner</T><Masthead lead="Settings" size={tablet ? 68 : 48} room={wide} /></View>
      <Home go={setPage} />
      <Sheet open={page !== null} title={page ? TITLE[page] : ''} onClose={home}>
        {page === 'pin' && <ChangePin onDone={home} />}
        {page === 'backup' && <Backup />}
        {page === 'restore' && <Restore />}
        {page === 'erase' && <><T>This deletes your ledger, tasks, recordings, photos and settings from this phone, signs out of every connected service, and cannot be undone.</T><Button title="Keep my planner" onPress={home} /><Row><TextButton title="Erase it all" color={C.red} onPress={() => void eraseEverything()} /></Row></>}
      </Sheet>
    </View>
  );
}

const FIRST = ['9', '12', '15', '18'];
const LAST = ['20', '21', '22'];
const hours = (list: string[]) => Object.fromEntries(list.map((h) => [h, hourName(Number(h))]));
const LOCKS = ['0', '30', '120', '600'] as const;

function Home({ go }: { go: (p: Page) => void }) {
  const s = useSettings();
  const set = (p: Partial<S>) => void saveSettings(p);
  const [bioReady, setBioReady] = useState(false);
  const [bio, setBio] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    void secrets.biometricsReady().then(setBioReady);
    void vault.biometricsOn().then(setBio);
  }, []);
  const remind = (k: keyof S['reminders']) => async (v: boolean) => {
    if (v && !(await keepOpen(askToNotify))) return setProblem('Notifications are off for BLOOM. Turn them on in your phone settings.');
    await saveSettings({ reminders: { ...s.reminders, [k]: v } });
    await refreshReminders();
  };
  const nudge = async (p: Partial<S['applyHours']>) => {
    await saveSettings({ applyHours: { ...s.applyHours, ...p } });
    await refreshReminders();
  };
  const sms = async (v: boolean) => {
    if (v && !(await keepOpen(askForSms))) return setProblem('BLOOM was not allowed to read messages. You can still paste them in.');
    // The first import reaches back 90 days.
    await saveSettings({ smsImport: v, ...(v && !s.smsSyncedAt ? { smsSyncedAt: Date.now() - 90 * 86_400_000 } : {}) });
    if (v) await syncSms();
  };
  const steps = async (v: boolean) => {
    try {
      if (v && !((await health.available()) && (await keepOpen(health.connect)))) return setProblem(`${health.source} is not available or was not allowed.`);
      await saveSettings({ healthSync: v });
      if (v) await syncHealth();
    } catch {
      setProblem(`${health.source} could not be read just now.`);
    }
  };
  const face = async (v: boolean) => {
    try {
      await keepOpen(() => setBiometrics(v));
      setBio(v);
    } catch {
      setProblem('Face ID or fingerprint could not be turned on.');
    }
  };
  return (
    <>
      {problem && <T kind="strong" accessibilityLiveRegion="polite">{problem}</T>}
      <Split gap={44} inner={18} a={<>
      <Saved label="Your name" value={s.name} onSave={(name) => set({ name })} />
      <Head>Lock and privacy</Head>
      {bioReady && <Toggle title="Face ID or fingerprint" note="Your PIN always works too." value={bio} onChange={(v) => void face(v)} />}
      <Toggle title="Privacy masking" note="Covers amounts, Slack messages, follow-ups and synced event titles." value={s.hideMoney} onChange={(hideMoney) => set({ hideMoney })} />
      {Platform.OS !== 'ios' && <Toggle title="Allow screenshots" note={s.screenshots ? 'Screenshots, screen recording and casting can show what is open. The PIN screen stays blocked.' : 'Off blocks screenshots, screen recording and casting of your planner.'} value={s.screenshots} onChange={(screenshots) => set({ screenshots })} />}
      <T kind="strong">Lock after leaving</T>
      <Choice options={LOCKS} labels={{ '0': 'At once', '30': '30 seconds', '120': '2 minutes', '600': '10 minutes' }} value={(LOCKS.find((x) => x === String(s.lockAfterSec)) ?? '30')} onChange={(v) => set({ lockAfterSec: Number(v) })} />
      <Row wrap gap={20}><TextButton title="Change PIN" onPress={() => go('pin')} /><TextButton title="Lock now" onPress={() => void lock()} /></Row>

      <Head>Reminders</Head>
      <Toggle title="Teach yourself" note="Every day at 8:00 PM" value={s.reminders.recap} onChange={(v) => void remind('recap')(v)} />
      <Toggle title="LinkedIn requests" note="Every day at 12:30 PM" value={s.reminders.connect} onChange={(v) => void remind('connect')(v)} />
      <Toggle title="Fortnightly post" note="14 days after your last one, at 10:00 AM" value={s.reminders.post} onChange={(v) => void remind('post')(v)} />
      <Toggle title="Tech horizon reading" note="Saturdays at 4:00 PM" value={s.reminders.reading} onChange={(v) => void remind('reading')(v)} />
      <Toggle title="Vitamins" note="Every day at 8:00 AM" value={s.reminders.vitamins} onChange={(v) => void remind('vitamins')(v)} />
      <Toggle title="Apply before the day ends" note="Twice on the day you chose for an opportunity, until you mark it applied" value={s.reminders.apply} onChange={(v) => void remind('apply')(v)} />
      {s.reminders.apply && (
        <Row wrap gap={18} style={{ alignItems: 'flex-start' }}>
          <View style={{ gap: 8 }}><T kind="micro">First nudge</T><Choice options={FIRST} labels={hours(FIRST)} value={String(s.applyHours.first)} onChange={(v) => void nudge({ first: Number(v) })} /></View>
          <View style={{ gap: 8 }}><T kind="micro">Last call</T><Choice options={LAST} labels={hours(LAST)} value={String(s.applyHours.last)} onChange={(v) => void nudge({ last: Number(v) })} /></View>
        </Row>
      )}
      {Platform.OS === 'android' && <T kind="small">For reminders on the exact minute, allow "Alarms and reminders" for BLOOM in your phone settings. Otherwise Android may run a few minutes late.</T>}
      {Platform.OS !== 'web' && <Row><TextButton title="Open phone settings" onPress={() => void Linking.openSettings()} /></Row>}


      <Head>My targets</Head>
      <Saved label="Water a day, in ml" value={String(s.waterTarget)} number min={250} max={10000} onSave={(v) => set({ waterTarget: +v })} />
      <Saved label="Steps a day" value={String(s.stepTarget)} number min={500} max={100000} onSave={(v) => set({ stepTarget: +v })} />
      <Saved label="LinkedIn requests a day" value={String(s.connectTarget)} number min={1} max={100} onSave={(v) => set({ connectTarget: +v })} />
      <Saved label="Picnics a semester" value={String(s.picnicTarget)} number min={1} max={50} onSave={(v) => set({ picnicTarget: +v })} />
      <Saved label="Clubs, separated by commas" value={s.clubs.join(', ')} onSave={(v) => set({ clubs: list(v) })} />
      <Saved label="Vitamins and supplements, separated by commas" value={s.vitamins.join(', ')} onSave={(v) => set({ vitamins: list(v) })} />
      </>} b={<>
      <Head>Connections</Head>
      <Connections />

      <Head>On this device</Head>
      {smsSupported ? <Toggle title="Read M-Pesa messages" note="Only messages from MPESA, and only on this phone." value={s.smsImport} onChange={(v) => void sms(v)} /> : <T kind="small">{Platform.OS === 'ios' ? 'iPhones do not let apps read messages. Paste them on the Money page, or make a Shortcut that sends each MPESA message to bloom://mpesa?text= and BLOOM will offer to add it.' : 'Reading M-Pesa messages works in the Android app.'}</T>}
      {Platform.OS !== 'web' && <Toggle title={`Steps from ${health.source}`} value={s.healthSync} onChange={(v) => void steps(v)} />}
      <Toggle title="Transcribe on this phone only" note="Off lets your phone maker's speech service hear recordings when the phone cannot do it alone." value={s.onDeviceSpeech} onChange={(onDeviceSpeech) => set({ onDeviceSpeech })} />
      <ClaudeKey />

      {Platform.OS !== 'web' && <><Head>Touch</Head><Toggle title="Vibration" note="A small touch when you press or finish something. The planner has no sounds." value={s.haptics} onChange={(haptics) => set({ haptics })} /></>}

      <Head>Your data</Head>
      <T kind="small">Everything stays encrypted on this phone. A backup is one file locked with a passphrase you choose. Sign-ins to connected services are never in it.</T>
      {canBackUp ? <Row wrap gap={20}><TextButton title="Back up" onPress={() => go('backup')} /><TextButton title="Restore a backup" onPress={() => go('restore')} /></Row> : <T kind="small">Backups work in the phone app.</T>}
      <Row><TextButton title="Erase everything" color={C.red} onPress={() => go('erase')} /></Row>
      </>} />
    </>
  );
}

const list = (v: string) => [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 12);
const Head = ({ children }: { children: string }) => <View style={{ gap: 18, marginTop: 6 }}><Rule /><T kind="head" accessibilityRole="header">{children}</T></View>;

/** Saves when you leave the box. A number outside its range snaps back. */
function Saved({ label, value, onSave, number, min = 0, max = Infinity }: { label: string; value: string; onSave: (v: string) => void; number?: boolean; min?: number; max?: number }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <Field label={label} value={v} onChangeText={setV} keyboardType={number ? 'number-pad' : 'default'} maxLength={number ? 6 : 200} onEndEditing={() => {
    const t = v.trim();
    if (number && !(/^\d+$/.test(t) && +t >= min && +t <= max)) return setV(value);
    if (t !== value) onSave(t);
  }} />;
}

function ClaudeKey() {
  const [has, setHas] = useState(false);
  const [v, setV] = useState('');
  useEffect(() => void getAiKey().then((k) => setHas(!!k)), []);
  if (has) return <Row between><View style={{ flex: 1 }}><T kind="strong">Claude is connected</T><T kind="small">Helps with intro notes, summaries and check-ins when you ask. It never sees your money or your task names.</T></View><TextButton title="Remove key" onPress={() => void setAiKey('').then(() => setHas(false))} /></Row>;
  return (
    <>
      <Field label="Claude API key, optional" hint="Adds AI intro notes, summaries and life coach replies. Your key is kept in the phone's secure storage and use is billed to your Anthropic account." value={v} onChangeText={setV} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="sk-ant-..." />
      {v.trim().startsWith('sk-ant-') && <Button small title="Save key" onPress={() => void setAiKey(v.trim()).then(() => (setHas(true), setV('')))} />}
    </>
  );
}

function ChangePin({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<'old' | 'new' | 'again' | 'done'>('old');
  const [old, setOld] = useState('');
  const [next, setNext] = useState('');
  const [wait, setWait] = useState(0);
  useEffect(() => void vault.waitMs().then(setWait), []);
  if (step === 'done') return <><T kind="strong">Your new PIN is set.</T><Button title="Back to settings" onPress={onDone} /></>;
  if (step === 'old') return <PinPad key="old" title="Your current PIN" wait={wait} onFull={async (p) => {
    const r = await vault.unlockWithPin(p);
    if (!r.ok) return setWait(r.waitMs), 'That is not it. Try again.';
    setOld(p);
    setStep('new');
    return null;
  }} />;
  if (step === 'new') return <PinPad key="new" title="New PIN" onFull={async (p) => {
    if (weakPin(p)) return 'That one is easy to guess. Try another.';
    setNext(p);
    setStep('again');
    return null;
  }} />;
  return <PinPad key="again" title="New PIN once more" onFull={async (p) => {
    if (p !== next) return 'Those did not match. Try again.';
    if (!(await changePin(old, next)).ok) return 'The PIN could not be changed.';
    setStep('done');
    return null;
  }} />;
}

function Backup() {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setState(null);
    try {
      await shareBackup(a, dayKey(new Date()));
      setState('Done. Keep the file and the passphrase in different places.');
      (setA(''), setB(''));
    } catch {
      setState('The backup could not be made. Check your free space and try again.');
    }
    setBusy(false);
  };
  return (
    <>
      <T>The file holds everything, including recordings and photos. It cannot be opened without this passphrase, and nobody can reset it for you.</T>
      <Field label="Passphrase, at least 12 characters" value={a} onChangeText={setA} secureTextEntry autoCapitalize="none" autoCorrect={false} hint="Four random words work well." />
      <Field label="Type it again" value={b} onChangeText={setB} secureTextEntry autoCapitalize="none" autoCorrect={false} />
      {b.length > 0 && a !== b && <T kind="small">These do not match yet.</T>}
      {state && <T kind="strong">{state}</T>}
      <Button title={busy ? 'Encrypting...' : 'Make the backup'} disabled={busy || a.length < 12 || a !== b} onPress={() => void run()} />
    </>
  );
}

function Restore() {
  const [file, setFile] = useState<string | null>(null);
  const [pass, setPass] = useState('');
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!file) return;
    setBusy(true);
    setState(null);
    try {
      await restoreBackup(file, pass);
      await reloadStore();
      await refreshReminders();
      setState('Everything is restored.');
    } catch (e) {
      setState(`${e instanceof Error ? e.message : 'That did not work.'} Nothing was changed. Choose the file again to retry.`);
    }
    (setFile(null), setPass(''));
    setBusy(false);
  };
  return (
    <>
      <T kind="strong">Restoring replaces everything in this planner with the backup.</T>
      <Button small tone="light" title={file ? 'File chosen' : 'Choose the backup file'} onPress={() => void pickBackup().then(setFile, () => setState('That file could not be opened.'))} />
      <Field label="Its passphrase" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" autoCorrect={false} />
      {state && <T kind="strong">{state}</T>}
      <Button title={busy ? 'Unlocking...' : 'Replace and restore'} disabled={busy || !file || !pass} onPress={() => void run()} />
    </>
  );
}
