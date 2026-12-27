import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { type AudioPlayer, createAudioPlayer } from 'expo-audio';
import { remove, removeBlob, save, useAll } from '../data/store';
import type { VoiceNote } from '../data/types';
import { newId } from '../lib/id';
import { streakOf } from '../lib/streak';
import { clock, inPeriod, shortMonth, stampFor } from '../lib/time';
import { guessTopic, mmss, TOPIC_NAMES, toWave } from '../lib/voice';
import { getAiKey, summarise } from '../platform/ai';
import { cue } from '../platform/feedback';
import { absorb, reveal, sweepTemp } from '../platform/files';
import { canRecord, type Recording, useRecorder } from '../platform/recorder';
import { celebrate } from '../ui/Celebrate';
import { Planned } from '../ui/Entries';
import { Button, Card, Choice, DeleteButton, Empty, Field, Heading, Hero, Item, Row, T, Tag } from '../ui/kit';
import { Split } from '../ui/layout';
import type { PageProps } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { C } from '../ui/theme';
import { ClassroomWork } from './Classroom';

type Draft = { recording: Recording | null };

export function Academics({ period, now }: PageProps) {
  const notes = useAll('voice');
  const streak = useMemo(() => streakOf(notes.map((n) => n.at), now), [notes, now]);
  const [topic, setTopic] = useState('All');
  const [find, setFind] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openId, setOpen] = useState<string | null>(null);
  const here = notes.filter((n) => inPeriod(period, n.at));
  const q = find.trim().toLowerCase();
  const list = here
    .filter((n) => (topic === 'All' || n.topic === topic) && (!q || `${n.title} ${n.tags.join(' ')} ${n.transcript} ${n.summary ?? ''}`.toLowerCase().includes(q)))
    .sort((a, b) => b.at - a.at);
  const open = notes.find((n) => n.id === openId);
  return (
    <View>
      <Hero label="Learning streak" value={`${streak.days} ${streak.days === 1 ? 'day' : 'days'}`} note={`${streak.doneToday ? "Today's summary is saved." : streak.days ? 'Record a summary today to keep it going.' : 'Save one short summary to start.'}${streak.best > streak.days ? ` Your best is ${streak.best}.` : ''}`}>
        {inPeriod(period, now) && <Recorder onRecorded={(recording) => setDraft({ recording })} onType={() => setDraft({ recording: null })} />}
      </Hero>

      <Split a={<><ClassroomWork now={now} /><Planned pillar="academics" period={period} now={now} /></>} b={<>
      <Heading>Your summaries</Heading>
      {here.length > 2 && (
        <View style={{ gap: 10, marginBottom: 14 }}>
          <Choice options={['All', ...TOPIC_NAMES.filter((t) => here.some((n) => n.topic === t))]} value={topic} onChange={setTopic} />
          <Field label="Search your summaries" value={find} onChangeText={setFind} autoCorrect={false} />
        </View>
      )}
      {list.length === 0 ? <Empty title={here.length ? 'No match' : 'No summaries here yet'} body={here.length ? 'Try another word or topic.' : 'Explain one thing you learned, as if to a friend.'} /> : list.map((n, i) => <NoteCard key={n.id} first={i === 0} note={n} onOpen={() => setOpen(n.id)} />)}
      </>} />

      <Sheet open={!!draft} title="Save summary" onClose={() => (setDraft(null), sweepTemp())}>{draft && <NoteForm draft={draft} at={stampFor(period, now)} streak={streak} onDone={() => setDraft(null)} />}</Sheet>
      <Sheet open={!!open} title={open?.title ?? ''} onClose={() => setOpen(null)}>{open && <NoteDetail key={open.id} note={open} onClose={() => setOpen(null)} />}</Sheet>
    </View>
  );
}

function Recorder({ onRecorded, onType }: { onRecorded: (r: Recording) => void; onType: () => void }) {
  const mic = useRecorder(onRecorded);
  const [trail, setTrail] = useState<number[]>([]);
  useEffect(() => setTrail((t) => (mic.status === 'recording' ? [...t.slice(-31), mic.level] : [])), [mic.level, mic.seconds, mic.status]);
  const on = mic.status === 'recording';
  return (
    <>
      {on && (
        <Card fill={C.card} style={{ gap: 6 }}>
          <Waveform values={[...Array(32 - trail.length).fill(0.06), ...trail]} />
          <T kind="title" center>{mmss(mic.seconds)}</T>
          {mic.transcript ? <T kind="small" numberOfLines={2} center>{mic.transcript.slice(-120)}</T> : null}
        </Card>
      )}
      {mic.problem && <T kind="small" color={C.soft}>{mic.problem}</T>}
      <Row>
        {canRecord && <Button icon={on ? 'square' : 'mic'} title={on ? 'Stop' : mic.status === 'saving' ? 'Saving...' : 'Record'} disabled={mic.status === 'saving'} onPress={() => void (on ? mic.stop() : mic.start())} style={{ flex: 1 }} />}
        {!on && <Button tone={canRecord ? 'light' : 'main'} icon="pen-line" title={canRecord ? 'Type' : 'Write a summary'} onPress={onType} style={{ flex: 1 }} />}
      </Row>
    </>
  );
}

function Waveform({ values, progress = 1 }: { values: number[]; progress?: number }) {
  return (
    <Row gap={2} style={{ height: 40 }}>
      {values.map((v, i) => <View key={i} style={{ flex: 1, height: `${Math.max(8, v * 100)}%`, borderRadius: 3, backgroundColor: i / values.length <= progress ? C.champagne : '#D8CFC3' }} />)}
    </Row>
  );
}

function NoteForm({ draft, at, streak, onDone }: { draft: Draft; at: number; streak: { days: number; doneToday: boolean }; onDone: () => void }) {
  const r = draft.recording;
  const [transcript, setTranscript] = useState(r?.transcript ?? '');
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState(() => guessTopic(r?.transcript ?? ''));
  const [picked, setPicked] = useState(false);
  const [tags, setTags] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const blobId = r?.uri ? await absorb(r.uri, r.mime) : undefined;
      const words = transcript.trim();
      await save('voice', {
        id: newId(), at, blobId, transcript: words, topic: picked ? topic : guessTopic(words), seconds: r?.seconds ?? 0, wave: r ? toWave(r.levels) : [],
        title: title.trim() || words.split(/\s+/).slice(0, 6).join(' ') || `Summary at ${clock(at)}`,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 5),
      });
      onDone();
      if (streak.doneToday) cue('done');
      else celebrate(streak.days ? `${streak.days + 1} days in a row` : 'Day 1 of your streak');
    } catch {
      setProblem('This could not be saved. Your recording is still here, so please try again.');
      setBusy(false);
    }
  };
  return (
    <>
      {r && <><Waveform values={toWave(r.levels)} /><T kind="small" center>{mmss(r.seconds)} recorded</T></>}
      <Field label={r ? 'What you said' : 'What did you learn?'} multiline value={transcript} onChangeText={(t) => { setTranscript(t); if (!picked) setTopic(guessTopic(t)); }} style={{ minHeight: 120 }} placeholder={r ? 'No transcript this time. Add the key points if you like.' : ''} />
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={80} placeholder="Taken from your words if left empty" />
      <View style={{ gap: 6 }}><T kind="small">Topic</T><Choice options={TOPIC_NAMES} value={topic} onChange={(t) => (setTopic(t), setPicked(true))} /></View>
      <Field label="Tags, separated by commas" value={tags} onChangeText={setTags} autoCapitalize="none" />
      {problem && <T kind="strong">{problem}</T>}
      <Button title="Save" onPress={() => void submit()} disabled={busy || (!r && !transcript.trim())} />
    </>
  );
}

function NoteCard({ note: n, onOpen, first }: { note: VoiceNote; onOpen: () => void; first: boolean }) {
  const d = new Date(n.at);
  return <Item first={first} icon={n.blobId ? 'mic' : 'file-text'} title={n.title} note={[n.topic, `${d.getDate()} ${shortMonth(d.getMonth())}`, n.seconds ? mmss(n.seconds) : ''].filter(Boolean).join(' · ')} onPress={onOpen} label={`${n.title}, ${n.topic}. Open`} />;
}

const SPEEDS = ['1', '1.25', '1.5'] as const;

function Player({ note }: { note: VoiceNote }) {
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>('1');
  const [state, setState] = useState<{ playing: boolean; at: number }>({ playing: false, at: 0 });
  const [problem, setProblem] = useState(false);
  const live = useRef<{ player: AudioPlayer; done: () => void } | null>(null);
  const gone = useRef(false);
  const close = () => {
    live.current?.player.remove();
    live.current?.done();
    live.current = null;
  };
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      close();
    };
  }, []);
  const press = async () => {
    if (state.playing) return live.current?.player.pause();
    if (!live.current) {
      const file = await reveal(note.blobId!);
      if (!file) return setProblem(true);
      // The sheet may have closed while the recording was being decrypted.
      if (gone.current) return file.done();
      const player = createAudioPlayer({ uri: file.uri }, { updateInterval: 100 });
      player.addListener('playbackStatusUpdate', (s) => {
        setState({ playing: s.playing, at: s.currentTime });
        if (s.didJustFinish) void player.seekTo(0).then(() => player.pause());
      });
      live.current = { player, done: file.done };
    }
    live.current.player.setPlaybackRate(Number(speed), 'high');
    live.current.player.play();
  };
  return (
    <Card>
      <Waveform values={note.wave} progress={note.seconds ? state.at / note.seconds : 0} />
      <Row between style={{ marginTop: 8 }} wrap>
        <Button small icon={state.playing ? 'pause' : 'play'} title={state.playing ? 'Pause' : 'Play'} onPress={() => void press()} />
        <T kind="small">{mmss(state.at)} of {mmss(note.seconds)}</T>
      </Row>
      <View style={{ marginTop: 10 }}><Choice options={SPEEDS} labels={{ '1': '1x', '1.25': '1.25x', '1.5': '1.5x' }} value={speed} onChange={(s) => (setSpeed(s), live.current?.player.setPlaybackRate(Number(s), 'high'))} /></View>
      {problem && <T kind="small">This recording could not be opened.</T>}
    </Card>
  );
}

function NoteDetail({ note, onClose }: { note: VoiceNote; onClose: () => void }) {
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => void getAiKey().then((k) => setAi(!!k)), []);
  const tidy = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await save('voice', { ...note, ...(await summarise(note.transcript)) });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Try again in a moment.');
    }
    setBusy(false);
  };
  const erase = async () => {
    if (note.blobId) await removeBlob(note.blobId);
    await remove('voice', note.id);
    onClose();
  };
  return (
    <>
      <Row wrap gap={6}><Tag title={note.topic} />{note.tags.map((t) => <Tag key={t} title={t} />)}</Row>
      {note.blobId && <Player note={note} />}
      {note.summary && <Card style={{ gap: 4 }}><T kind="strong">In short</T><T>{note.summary}</T></Card>}
      {note.transcript ? <T selectable>{note.transcript}</T> : <T kind="small">This one has no transcript.</T>}
      {ai && note.transcript.length > 40 && <><Button small tone="light" title={busy ? 'Claude is reading...' : 'Summarise and tag with Claude'} onPress={() => void tidy()} disabled={busy} /><T kind="small">Sends these words, not the recording, to Claude.</T></>}
      {problem && <T kind="strong">{problem}</T>}
      <DeleteButton onDelete={() => void erase()} />
    </>
  );
}

export function useLearnGlance({ period, now }: PageProps) {
  const notes = useAll('voice');
  const { days } = streakOf(notes.map((n) => n.at), now);
  const n = notes.filter((x) => inPeriod(period, x.at)).length;
  return { big: String(n), small: `${n === 1 ? 'summary' : 'summaries'}, ${days}-day streak` };
}
