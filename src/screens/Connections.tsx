import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { chooseSlackChannels, connectClassroom, connectGoogle, connectSlack, connectTool, disconnectClassroom, disconnectGoogle, disconnectSlack, disconnectTool, type GoogleService, listSlackChannels, reasonFor, SLACK_MAX, syncClassroom, syncService, syncSlack } from '../data/connections';
import { saveSettings, useSettings } from '../data/store';
import type { SlackChannel } from '../data/types';
import { redirectFor, validClientId } from '../lib/google';
import { SLACK_NEW_APP } from '../lib/slack';
import { type Tool, TOOLS } from '../lib/tools';
import { clock, shortMonth } from '../lib/time';
import { googleClientId } from '../platform/google';
import { cue } from '../platform/feedback';
import { closeConnection, useConnect } from '../ui/connectStore';
import { Icon } from '../ui/Icon';
import { Button, Card, Chip, Field, Press, Row, T, Tag, TextButton, Toggle } from '../ui/kit';
import { Sheet } from '../ui/Sheet';
import { C } from '../ui/theme';

const GOOGLE: { id: GoogleService; name: string; what: string }[] = [
  { id: 'calendar', name: 'Google Calendar', what: 'Your events in the Master Calendar and Daily Schedule, and your time blocks in Google' },
  { id: 'drive', name: 'Google Drive and Docs', what: 'The names of your most recent files' },
  { id: 'gmail', name: 'Gmail', what: 'Starred mail as follow-ups. Subjects and senders only' },
];

const CLASSROOM = { name: 'Google Classroom', what: 'Your coursework and due dates, on Academics and in your calendar' };
const SLACK = { name: 'Slack', what: 'The channels you choose, on your Because She Can page' };

const when = (at: number) => (at ? `Synced ${new Date(at).getDate()} ${shortMonth(new Date(at).getMonth())}, ${clock(at)}` : 'Not synced yet');

/** The hub in Settings. Every service here is optional and off until its owner connects it. */
export function Connections() {
  const s = useSettings();
  const { id: open } = useConnect();
  const setOpen = (id: string) => useConnect.setState({ id });
  const state = (id: string) => (id === 'calendar' ? (s.calendar.on ? { syncedAt: s.calendar.syncedAt, problem: undefined } : undefined) : id === 'classroom' ? (s.classroom.on ? s.classroom : undefined) : id === 'slack' ? (s.slack.on ? s.slack : undefined) : s.tools[id as Tool['id']]);
  const google = GOOGLE.find((g) => g.id === open);
  const tool = TOOLS.find((t) => t.id === open);
  const row = (id: string, name: string, what: string, press: () => void, first: boolean) => {
    const on: { syncedAt: number; problem?: string } | undefined = state(id);
    return (
      <Press key={id} onPress={press} label={`${name}, ${on ? 'connected' : 'not connected'}`} give={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderColor: C.line }}>
        <View style={{ flex: 1 }}><T kind="strong">{name}</T><T kind="small" color={on?.problem ? C.oxblood : C.soft}>{on?.problem ?? (on ? when(on.syncedAt) : what)}</T></View>
        {on ? <Tag title={on.problem ? 'Check' : 'On'} dot={on.problem ? C.oxblood : C.champagne} /> : <Icon name="chevron-right" size={18} color={C.soft} weight={1.5} />}
      </Press>
    );
  };
  return (
    <>
      <T kind="small">Sign-ins are kept in this device's {Platform.OS === 'ios' ? 'Keychain' : 'secure keystore'}. What comes back is stored in your encrypted planner, locked with everything else and covered by privacy masking.</T>
      <Card style={{ paddingVertical: 4 }}>{row('slack', SLACK.name, SLACK.what, () => setOpen('slack'), true)}{row('classroom', CLASSROOM.name, CLASSROOM.what, () => setOpen('classroom'), false)}</Card>
      <Card style={{ paddingVertical: 4 }}>{[...GOOGLE, ...TOOLS].map((g, i) => row(g.id, g.name, g.what, () => setOpen(g.id), i === 0))}</Card>
      <Sheet open={open !== null} title={open === 'slack' ? SLACK.name : open === 'classroom' ? CLASSROOM.name : ((google ?? tool)?.name ?? '')} onClose={closeConnection}>
        {open === 'slack' ? <SlackForm /> : open === 'classroom' ? <ClassroomForm /> : google ? <GoogleForm key={google.id} id={google.id} on={!!state(google.id)} /> : tool ? <ToolForm key={tool.id} tool={tool} on={!!state(tool.id)} /> : null}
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

/** The signing certificate of the test builds made by this repository. Google checks it against the app. */
const TEST_SHA1 = '5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25';

function ClientId({ value, onChange, api, school }: { value: string; onChange: (v: string) => void; api: string; school?: boolean }) {
  const steps = [
    `In Google Cloud Console, make a project. In its API library, turn on the ${api}.`,
    school
      ? 'In Google Auth Platform, choose the External audience and add your school email under Test users. In testing mode Google ends the sign-in every seven days.'
      : 'In Google Auth Platform, choose the Personal user type if it is offered. In External testing mode, Google ends the sign-in every seven days.',
    Platform.OS === 'ios' ? 'Under Clients, create an iOS client with the bundle ID ke.bloom.planner.' : 'Under Clients, create an Android client with the package name and SHA-1 below. In its Advanced settings, turn on the custom URI scheme.',
    'Copy the client ID it gives you into the box above.',
  ];
  return (
    <>
      <Field label="Google client ID" value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} placeholder="123-abc.apps.googleusercontent.com" />
      <Card fill={C.parchment} style={{ gap: 6 }}>
        <T kind="strong">Getting a client ID, once</T>
        {steps.map((t, i) => <T key={t} kind="small">{i + 1}. {t}</T>)}
        {Platform.OS !== 'ios' && <View style={{ marginTop: 4 }}><T kind="micro">Package name</T><T kind="small" color={C.ink} selectable>ke.bloom.planner</T><T kind="micro" style={{ marginTop: 6 }}>SHA-1 of the test build</T><T kind="small" color={C.ink} selectable>{TEST_SHA1}</T></View>}
        <Row wrap gap={20}><TextButton title="Open Google Cloud Console" onPress={() => void Linking.openURL('https://console.cloud.google.com/auth/clients')} /></Row>
        {Platform.OS !== 'web' && validClientId(value) && <T kind="small" selectable>Returns to {redirectFor(value.trim(), Platform.OS, 'ke.bloom.planner')}</T>}
      </Card>
    </>
  );
}

function Connected({ busy, onSync, onLeave }: { busy: boolean; onSync: () => void; onLeave: () => void }) {
  return <><Button title={busy ? 'Syncing...' : 'Sync now'} icon="refresh-cw" disabled={busy} onPress={onSync} /><Row><TextButton title="Disconnect" color={C.oxblood} disabled={busy} onPress={onLeave} /></Row></>;
}

function ClassroomForm() {
  const { classroom } = useSettings();
  const [clientId, setClientId] = useState('');
  const { busy, run, line } = useJob();
  useEffect(() => void googleClientId('school').then((x) => x && setClientId(x)), []);
  return (
    <>
      <T>Your classes, set work and what you have handed in. The planner only reads your own work, and changes nothing in Classroom.</T>
      {!classroom.on && <T kind="small">Sign in with the account you use for Classroom. It can be a different one from your calendar. Some schools have to approve an app first, and Google will say so when you sign in.</T>}
      {!classroom.on && <ClientId school value={clientId} onChange={setClientId} api="Google Classroom API" />}
      {line}
      {classroom.on ? <Connected busy={busy} onSync={() => void run(syncClassroom, 'Up to date.')} onLeave={() => void run(disconnectClassroom, 'Disconnected. Its copies are gone from this device.')} />
        : <Button title={busy ? 'Waiting for Google...' : 'Continue with Google'} disabled={busy || !clientId.trim()} onPress={() => void run(() => connectClassroom(clientId), 'Connected.')} />}
    </>
  );
}

function SlackForm() {
  const { slack } = useSettings();
  const [token, setToken] = useState('');
  const [list, setList] = useState<SlackChannel[] | null>(null);
  const [picked, setPicked] = useState<string[]>(slack.channels.map((c) => c.id));
  const [find, setFind] = useState('');
  const { busy, run, line } = useJob();
  const connect = () => run(async () => {
    setList(await connectSlack(token));
    setToken('');
  }, 'Connected. Now choose the channels to show.');
  // Channels the connection picked by name start out ticked.
  const chosen = slack.channels.map((c) => c.id).join();
  useEffect(() => setPicked(chosen ? chosen.split(',') : []), [chosen]);
  useEffect(() => {
    if (!slack.on || list || Platform.OS === 'web') return;
    listSlackChannels().then(setList, () => {});
  }, [slack.on, list]);
  if (!slack.on) return (
    <>
      <T>Shows the channels you choose on your Because She Can page. The planner can only read. It cannot post, and it does not ask for your direct messages.</T>
      <Card fill={C.parchment} style={{ gap: 6 }}>
        <T kind="strong">Getting your token, once</T>
        {['Press Create the Slack app. Slack opens with everything filled in.', 'Choose the Because She Can workspace, press Next, then Create.', 'Press Install to Workspace, then Allow. Some workspaces ask an admin to approve it first.', 'Open OAuth & Permissions and copy the User OAuth Token, which starts with xoxp-.', 'Paste it below and press Connect.'].map((t, i) => <T key={t} kind="small">{i + 1}. {t}</T>)}
        <Row><TextButton title="Create the Slack app" onPress={() => void Linking.openURL(SLACK_NEW_APP)} /></Row>
      </Card>
      <Field label="User OAuth Token" value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="xoxp-..." />
      {line}
      <Button title={busy ? 'Checking...' : 'Connect'} disabled={busy || !token.trim()} onPress={() => void connect()} />
    </>
  );
  const known = list ?? slack.channels;
  const shown = known.filter((c) => !find.trim() || c.name.includes(find.trim().toLowerCase())).slice(0, 40);
  const flip = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < SLACK_MAX ? [...p, id] : p));
  const changed = [...picked].sort().join() !== chosen.split(',').filter(Boolean).sort().join();
  return (
    <>
      <T>{slack.team ? `Connected to ${slack.team}.` : 'Connected.'} Choose up to {SLACK_MAX} channels.</T>
      {known.length > 12 && <Field label="Find a channel" value={find} onChangeText={setFind} autoCapitalize="none" autoCorrect={false} />}
      <Row wrap gap={8}>{shown.map((c) => <Chip key={c.id} title={`#${c.name}`} on={picked.includes(c.id)} onPress={() => flip(c.id)} />)}</Row>
      {known.length === 0 && <T kind="small">{list ? 'You have not joined any channels in this workspace.' : 'Reading your channels...'}</T>}
      {line}
      {changed && <Button title={busy ? 'Reading...' : 'Show these channels'} disabled={busy} onPress={() => void run(() => chooseSlackChannels(known.filter((c) => picked.includes(c.id))), 'Up to date.')} />}
      {changed ? <Row><TextButton title="Disconnect" color={C.oxblood} disabled={busy} onPress={() => void run(disconnectSlack, 'Disconnected.')} /></Row> : <Connected busy={busy} onSync={() => void run(syncSlack, 'Up to date.')} onLeave={() => void run(disconnectSlack, 'Disconnected. The token and its copies are gone from this device.')} />}
    </>
  );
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
          <ClientId value={clientId} onChange={setClientId} api={api} />
        </>
      )}
      {line}
      {on ? <Connected busy={busy} onSync={() => void run(() => syncService(id), 'Up to date.')} onLeave={() => void run(() => disconnectGoogle(id), 'Disconnected. Its copies are gone from this device.')} />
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
      {on ? <Connected busy={busy} onSync={() => void run(() => syncService(tool.id), 'Up to date.')} onLeave={() => void run(() => disconnectTool(tool.id), 'Disconnected. The token and its copies are gone from this device.')} />
        : <Button title={busy ? 'Checking...' : 'Connect'} disabled={busy || !ready} onPress={() => void run(async () => (await connectTool(tool, creds()), setV({})), 'Connected.')} />}
    </>
  );
}
