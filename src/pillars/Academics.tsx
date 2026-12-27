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
import { Choice, Cut, Empty, Field, Heading, Press, Ribbon, Row, T, Tag, TextButton } from '../ui/kit';
import type { PageProps } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { Sticker } from '../ui/stickers';
import { C } from '../ui/theme';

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
      <Row gap={12} style={{ marginTop: 6 }}>
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Sticker name="flame" size={96} tilt={-5} />
        </View>
        <View style={{ flex: 1 }}>
          <T kind="display">{streak.days} {streak.days === 1 ? 'day' : 'days'}</T>
          <T kind="small">{streak.doneToday ? 'Today is in the vault.' : streak.days ? 'Teach yourself tonight to keep it going.' : 'Start a streak with one short summary.'}{streak.best > streak.days ? ` Best so far: ${streak.best}.` : ''}</T>
        </View>
      </Row>
      {inPeriod(period, now) && <Deck onRecorded={(recording) => setDraft({ recording })} onType={() => setDraft({ recording: null })} />}

      <Heading>Summary vault</Heading>
      {here.length > 2 && (
        <View style={{ gap: 10, marginBottom: 14 }}>
          <Choice options={['All', ...TOPIC_NAMES.filter((t) => here.some((n) => n.topic === t))]} value={topic} onChange={setTopic} />
          <Field label="Search your summaries" value={find} onChangeText={setFind} autoCorrect={false} />
        </View>
      )}
      {list.length === 0 ? <Empty sticker="tape" title={here.length ? 'No match' : 'No tapes from this time'} body={here.length ? 'Try another word or topic.' : 'Explain one thing you learned, as if to a friend.'} /> : list.map((n) => <NoteCard key={n.id} note={n} onOpen={() => setOpen(n.id)} />)}

      <Sheet open={!!draft} title="Keep this summary" onClose={() => (setDraft(null), sweepTemp())}>{draft && <NoteForm draft={draft} at={stampFor(period, now)} streak={streak} onDone={() => setDraft(null)} />}</Sheet>
      <Sheet open={!!open} title={open?.title ?? ''} onClose={() => setOpen(null)}>{open && <NoteDetail key={open.id} note={open} onClose={() => setOpen(null)} />}</Sheet>
    </View>
  );
}

function Deck({ onRecorded, onType }: { onRecorded: (r: Recording) => void; onType: () => void }) {
  const mic = useRecorder(onRecorded);
  const [trail, setTrail] = useState<number[]>([]);
  useEffect(() => setTrail((t) => (mic.status === 'recording' ? [...t.slice(-31), mic.level] : [])), [mic.level, mic.seconds, mic.status]);
  const on = mic.status === 'recording';
  return (
    <Cut fill={C.candy} seed={8} pad={16} style={{ marginTop: 14 }}>
      <View style={{ backgroundColor: C.cream, borderRadius: 10, borderWidth: 2, borderColor: C.ink, padding: 12, minHeight: 104, justifyContent: 'center' }}>
        {on ? (
          <>
            <Waveform values={[...Array(32 - trail.length).fill(0.06), ...trail]} />
            <T kind="title" center style={{ marginTop: 6 }}>{mmss(mic.seconds)}</T>
            {mic.transcript ? <T kind="small" numberOfLines={2} center>{mic.transcript.slice(-120)}</T> : null}
          </>
        ) : <T kind="hand" center>{mic.status === 'saving' ? 'Putting the tape away...' : 'What did today teach you?'}</T>}
      </View>
      {mic.problem && <T kind="small" color={C.ink} style={{ marginTop: 8 }}>{mic.problem}</T>}
      <Row style={{ marginTop: 12 }} between>
        {canRecord && <Ribbon title={on ? 'Stop' : 'Record'} color={on ? C.butter : C.cream} disabled={mic.status === 'saving'} onPress={() => void (on ? mic.stop() : mic.start())} style={{ flex: 1 }} />}
        {!on && <Ribbon title="Type it" color={C.pastel} onPress={onType} style={{ flex: 1 }} />}
      </Row>
    </Cut>
  );
}

function Waveform({ values, progress = 1 }: { values: number[]; progress?: number }) {
  return (
    <Row gap={2} style={{ height: 40 }}>
      {values.map((v, i) => <View key={i} style={{ flex: 1, height: `${Math.max(8, v * 100)}%`, borderRadius: 3, backgroundColor: i / values.length <= progress ? C.rouge : C.cherry }} />)}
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
      else celebrate('flame', `${streak.days + 1} ${streak.days ? 'days in a row!' : 'day. The streak begins!'}`);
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
      <Ribbon title="Save to the vault" onPress={() => void submit()} disabled={busy || (!r && !transcript.trim())} />
    </>
  );
}

function NoteCard({ note: n, onOpen }: { note: VoiceNote; onOpen: () => void }) {
  const d = new Date(n.at);
  return (
    <Press onPress={onOpen} squish={0.98} label={`${n.title}, ${n.topic}. Open`} style={{ marginBottom: 12 }}>
      <Cut seed={n.title.length + 1} pad={14}>
        <Row gap={12}>
          <Sticker name={n.blobId ? 'tape' : 'cap'} size={50} tilt={-5} />
          <View style={{ flex: 1, gap: 3 }}>
            <T kind="strong" numberOfLines={2}>{n.title}</T>
            <Row gap={5} wrap><Tag title={n.topic} color={C.pastel} /><T kind="small">{d.getDate()} {shortMonth(d.getMonth())}{n.seconds ? `, ${mmss(n.seconds)}` : ''}</T></Row>
          </View>
        </Row>
      </Cut>
    </Press>
  );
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
      // The sheet may have closed while the tape was being decrypted.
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
    <Cut fill={C.blush} pad={14}>
      <Waveform values={note.wave} progress={note.seconds ? state.at / note.seconds : 0} />
      <Row between style={{ marginTop: 8 }} wrap>
        <Ribbon small title={state.playing ? 'Pause' : 'Play'} onPress={() => void press()} />
        <T kind="small">{mmss(state.at)} of {mmss(note.seconds)}</T>
      </Row>
      <View style={{ marginTop: 10 }}><Choice options={SPEEDS} labels={{ '1': '1x', '1.25': '1.25x', '1.5': '1.5x' }} value={speed} onChange={(s) => (setSpeed(s), live.current?.player.setPlaybackRate(Number(s), 'high'))} /></View>
      {problem && <T kind="small">This recording could not be opened.</T>}
    </Cut>
  );
}

function NoteDetail({ note, onClose }: { note: VoiceNote; onClose: () => void }) {
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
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
      <Row wrap gap={6}><Tag title={note.topic} color={C.pastel} />{note.tags.map((t) => <Tag key={t} title={t} />)}</Row>
      {note.blobId && <Player note={note} />}
      {note.summary && <Cut fill={C.butter} pad={14}><T kind="strong">In short</T><T>{note.summary}</T></Cut>}
      {note.transcript ? <T selectable>{note.transcript}</T> : <T kind="small">This one has no transcript.</T>}
      {ai && note.transcript.length > 40 && <><Ribbon small color={C.pastel} title={busy ? 'Claude is reading...' : 'Summarise and tag with Claude'} onPress={() => void tidy()} disabled={busy} /><T kind="small">Sends these words, not the recording, to Claude.</T></>}
      {problem && <T kind="strong">{problem}</T>}
      {sure ? <Row between><T kind="strong">Delete it for good?</T><Row><TextButton title="Keep" onPress={() => setSure(false)} /><TextButton title="Delete" onPress={() => void erase()} /></Row></Row> : <TextButton title="Delete" onPress={() => setSure(true)} />}
    </>
  );
}

export function useLearnGlance({ period, now }: PageProps) {
  const notes = useAll('voice');
  const { days } = streakOf(notes.map((n) => n.at), now);
  const n = notes.filter((x) => inPeriod(period, x.at)).length;
  return { big: String(n), small: `${n === 1 ? 'summary' : 'summaries'}, ${days}-day streak` };
}
