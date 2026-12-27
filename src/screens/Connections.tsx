import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { connectGoogle, connectTool, disconnectGoogle, disconnectTool, type GoogleService, reasonFor, syncService } from '../data/connections';
import { saveSettings, useSettings } from '../data/store';
import { redirectFor, validClientId } from '../lib/google';
import { type Tool, TOOLS } from '../lib/tools';
import { clock, shortMonth } from '../lib/time';
import { googleClientId } from '../platform/google';
import { cue } from '../platform/feedback';
import { Icon } from '../ui/Icon';
import { Button, Card, Field, Press, Row, T, Tag, TextButton, Toggle } from '../ui/kit';
import { Sheet } from '../ui/Sheet';
import { C } from '../ui/theme';

const GOOGLE: { id: GoogleService; name: string; what: string }[] = [
  { id: 'calendar', name: 'Google Calendar', what: 'Your events in the Master Calendar and Daily Schedule, and your time blocks in Google' },
  { id: 'drive', name: 'Google Drive and Docs', what: 'The names of your most recent files' },
  { id: 'gmail', name: 'Gmail', what: 'Starred mail as follow-ups. Subjects and senders only' },
];

const when = (at: number) => (at ? `Synced ${new Date(at).getDate()} ${shortMonth(new Date(at).getMonth())}, ${clock(at)}` : 'Not synced yet');

/** The hub in Settings. Every service here is optional and off until its owner connects it. */
export function Connections() {
  const s = useSettings();
  const [open, setOpen] = useState<GoogleService | Tool | null>(null);
  const state = (id: string) => (id === 'calendar' ? (s.calendar.on ? { syncedAt: s.calendar.syncedAt, problem: undefined } : undefined) : s.tools[id as Tool['id']]);
  const row = (id: string, name: string, what: string, press: () => void, first: boolean) => {
    const on = state(id);
    return (
      <Press key={id} onPress={press} label={`${name}, ${on ? 'connected' : 'not connected'}`} give={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderColor: C.line }}>
        <View style={{ flex: 1 }}><T kind="strong">{name}</T><T kind="small" color={on?.problem ? C.oxblood : C.soft}>{on?.problem ?? (on ? when(on.syncedAt) : what)}</T></View>
        {on ? <Tag title={on.problem ? 'Check' : 'On'} dot={on.problem ? C.oxblood : C.champagne} /> : <Icon name="chevron-right" size={18} color={C.soft} weight={1.5} />}
      </Press>
    );
  };
  return (
    <>
      <T kind="small">Sign-ins are kept in your phone's {Platform.OS === 'ios' ? 'Keychain' : 'secure keystore'}. What comes back is stored in your encrypted planner, locked with everything else and covered by privacy masking.</T>
      <Card style={{ paddingVertical: 4 }}>{GOOGLE.map((g, i) => row(g.id, g.name, g.what, () => setOpen(g.id), i === 0))}</Card>
      <Card style={{ paddingVertical: 4 }}>{TOOLS.map((t, i) => row(t.id, t.name, t.what, () => setOpen(t), i === 0))}</Card>
      <Sheet open={open !== null} title={typeof open === 'string' ? GOOGLE.find((g) => g.id === open)!.name : (open?.name ?? '')} onClose={() => setOpen(null)}>
        {typeof open === 'string' ? <GoogleForm key={open} id={open} on={!!state(open)} /> : open ? <ToolForm key={open.id} tool={open} on={!!state(open.id)} /> : null}
      </Sheet>
    </>
  );
}

function useJob() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const run = async (job: () => Promise<unknown>, done: string) => {
    if (Platform.OS === 'web') return setNote({ text: 'Connections work in the phone app. This preview only shows sample data.', bad: true });
    setBusy(true);
    setNote(null);
    try {
      await job();
      cue('done');
      setNote({ text: done, bad: false });
    } catch (e) {
      setNote({ text: reasonFor(e), bad: true });
    }
    setBusy(false);
  };
  return { busy, run, line: note && <T kind="strong" color={note.bad ? C.oxblood : C.ink} accessibilityLiveRegion="polite">{note.text}</T> };
}

function GoogleForm({ id, on }: { id: GoogleService; on: boolean }) {
  const s = useSettings();
  const [clientId, setClientId] = useState('');
  const [push, setPush] = useState(s.calendar.push);
  const { busy, run, line } = useJob();
  useEffect(() => void googleClientId().then((x) => x && setClientId(x)), []);
  const api = { calendar: 'Google Calendar API', drive: 'Google Drive API', gmail: 'Gmail API' }[id];
  const flip = (v: boolean) => {
    setPush(v);
    // Sending blocks out needs a wider permission, so Google asks again.
    if (on) void run(async () => {
      try {
        if (v) await connectGoogle('calendar', clientId, true);
        else await saveSettings({ calendar: { ...s.calendar, push: false } });
      } catch (e) {
        setPush(!v);
        throw e;
      }
    }, v ? 'Your time blocks now go to Google Calendar.' : 'Blocks stay in the planner from now on.');
  };
  return (
    <>
      <T>{GOOGLE.find((g) => g.id === id)!.what}.</T>
      {id === 'calendar' && <Toggle title="Send my time blocks to Google" note="Blocks and events with a time. To-dos stay private." value={push} onChange={flip} />}
      {!on && (
        <>
          <Field label="Google client ID" value={clientId} onChangeText={setClientId} autoCapitalize="none" autoCorrect={false} placeholder="123-abc.apps.googleusercontent.com" />
          <Card fill={C.parchment} style={{ gap: 6 }}>
            <T kind="strong">Getting a client ID, once</T>
            <T kind="small">1. In Google Cloud Console, make a project and turn on the {api}.</T>
            <T kind="small">2. In Google Auth Platform, choose the Personal user type if it is offered. In External testing mode, Google ends the sign-in every seven days.</T>
            <T kind="small">3. Create a client of type {Platform.OS === 'ios' ? 'iOS with the bundle ID ke.bloom.planner' : 'Android with the package ke.bloom.planner and the SHA-1 of the build you installed. Under Advanced settings, turn on the custom URI scheme'}.</T>
            <Row><TextButton title="Open Google Cloud Console" onPress={() => void Linking.openURL('https://console.cloud.google.com/auth/clients')} /></Row>
            {Platform.OS !== 'web' && validClientId(clientId) && <T kind="small" selectable>Returns to {redirectFor(clientId.trim(), Platform.OS, 'ke.bloom.planner')}</T>}
          </Card>
        </>
      )}
      {line}
      {on ? <><Button title={busy ? 'Syncing...' : 'Sync now'} icon="refresh-cw" disabled={busy} onPress={() => void run(() => syncService(id), 'Up to date.')} /><Row><TextButton title="Disconnect" color={C.oxblood} disabled={busy} onPress={() => void run(() => disconnectGoogle(id), 'Disconnected. Its copies are gone from this phone.')} /></Row></>
        : <Button title={busy ? 'Waiting for Google...' : 'Continue with Google'} disabled={busy || !clientId.trim()} onPress={() => void run(() => connectGoogle(id, clientId, push), 'Connected.')} />}
    </>
  );
}

function ToolForm({ tool, on }: { tool: Tool; on: boolean }) {
  const [v, setV] = useState<Record<string, string>>({});
  const { busy, run, line } = useJob();
  const ready = tool.fields.every((f) => v[f.key]?.trim());
  const creds = () => Object.fromEntries(tool.fields.map((f) => [f.key, v[f.key]!.trim()]));
  return (
    <>
      <T>{tool.what}, shown on your CEO Era page. Nothing is ever changed in {tool.name}.</T>
      {!on && (
        <>
          <T kind="small">{tool.how}</T>
          <Row><TextButton title={`Open ${tool.name}`} onPress={() => void Linking.openURL(tool.link)} /></Row>
          {tool.fields.map((f) => <Field key={f.key} label={f.label} placeholder={f.placeholder} value={v[f.key] ?? ''} onChangeText={(t) => setV((x) => ({ ...x, [f.key]: t }))} secureTextEntry={f.secret} autoCapitalize="none" autoCorrect={false} />)}
        </>
      )}
      {line}
      {on ? <><Button title={busy ? 'Syncing...' : 'Sync now'} icon="refresh-cw" disabled={busy} onPress={() => void run(() => syncService(tool.id), 'Up to date.')} /><Row><TextButton title="Disconnect" color={C.oxblood} disabled={busy} onPress={() => void run(() => disconnectTool(tool.id), 'Disconnected. The token and its copies are gone from this phone.')} /></Row></>
        : <Button title={busy ? 'Checking...' : 'Connect'} disabled={busy || !ready} onPress={() => void run(async () => (await connectTool(tool, creds()), setV({})), 'Connected.')} />}
    </>
  );
}
