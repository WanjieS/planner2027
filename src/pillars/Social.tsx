import { type ReactNode, useEffect, useState } from 'react';
import { Image, Linking, Platform, View } from 'react-native';
import { refreshReminders } from '../data/actions';
import { remove, removeBlob, save, useAll, useSettings } from '../data/store';
import type { Picnic, Reading } from '../data/types';
import { newId } from '../lib/id';
import { FIELDS, introNote, NOTE_LIMIT, postPrompt } from '../lib/outreach';
import { nextPostDue, POST_EVERY_DAYS } from '../lib/reminders';
import { bucketsOf, dayDiff, inPeriod, periodOf, semesterOf, shortMonth, stampFor, type Timeframe } from '../lib/time';
import { getAiKey, writeIntro } from '../platform/ai';
import { cue } from '../platform/feedback';
import { photoUri, pickPhoto } from '../platform/files';
import { Bars } from '../ui/Bars';
import { celebrate } from '../ui/Celebrate';
import { Bloom, Chip, Choice, Cut, Empty, Field, Heading, Meter, Press, Ribbon, Row, T, Tag, Tape, TextButton } from '../ui/kit';
import type { PageProps } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { Sticker } from '../ui/stickers';
import { C } from '../ui/theme';

type Part = 'outreach' | 'clubs' | 'post' | 'picnics' | 'reading';
/** What each timeframe leads with. Anything left out lives on the other pages. */
const ORDER: Record<Timeframe, Part[]> = {
  daily: ['outreach', 'reading'],
  weekly: ['clubs', 'outreach', 'reading'],
  biweekly: ['post', 'outreach', 'clubs'],
  monthly: ['picnics', 'clubs', 'reading', 'outreach'],
  yearly: ['picnics', 'clubs', 'outreach', 'post', 'reading'],
};
const PARTS: Record<Part, (p: PageProps) => ReactNode> = {
  outreach: (p) => <Outreach {...p} />, clubs: (p) => <Clubs {...p} />, post: (p) => <PostCard {...p} />, picnics: (p) => <Picnics {...p} />, reading: (p) => <ReadingList {...p} />,
};
export const Social = (p: PageProps) => <View>{ORDER[p.period.tf].map((k) => <View key={k}>{PARTS[k](p)}</View>)}</View>;

const dateOf = (at: number) => `${new Date(at).getDate()} ${shortMonth(new Date(at).getMonth())}`;

function Outreach({ period, now }: PageProps) {
  const s = useSettings();
  const people = useAll('connection').filter((c) => inPeriod(period, c.at)).sort((a, b) => b.at - a.at);
  const [writing, setWriting] = useState(false);
  const daily = period.tf === 'daily';
  const quick = () => void save('connection', { id: newId(), name: '', role: '', industry: '', note: '', at: stampFor(period, now) }).then(() => {
    if (daily && people.length + 1 === s.connectTarget) celebrate('letter', `${s.connectTarget} hellos sent!`);
    else cue('done');
  });
  return (
    <>
      <Heading>LinkedIn hellos</Heading>
      <Cut fill={C.pastel} seed={5}>
        <Row between>
          <View style={{ flex: 1 }}>
            <T kind="display">{people.length}{daily ? `/${s.connectTarget}` : ''}</T>
            <T kind="small" color={C.burgundy}>{daily ? (people.length >= s.connectTarget ? 'All sent. Go and enjoy your day.' : 'connection requests today') : 'connection requests sent'}</T>
          </View>
          <Sticker name="letter" size={78} tilt={8} />
        </Row>
        {daily && <View style={{ marginTop: 10 }}><Meter label="Connection requests" value={people.length} max={s.connectTarget} color={C.rouge} /></View>}
        {daily && <Row style={{ marginTop: 14 }} between><Ribbon small color={C.cream} title="Write a note" onPress={() => setWriting(true)} style={{ flex: 1 }} /><Ribbon small color={C.butter} title="Sent one" onPress={quick} style={{ flex: 1 }} /></Row>}
      </Cut>
      {!daily && people.length > 0 && <View style={{ marginTop: 14 }}><Bars series={[{ name: 'Sent', color: C.moneyOut }]} format={(n) => `${n} sent`} rows={bucketsOf(period).map((b) => ({ label: b.label, long: b.long, values: [people.filter((c) => c.at >= +b.start && c.at < +b.end).length] }))} /></View>}
      {people.filter((c) => c.name).slice(0, 6).map((c) => (
        <Row key={c.id} between style={{ paddingVertical: 4 }}><View style={{ flex: 1 }}><T kind="strong">{c.name}</T><T kind="small">{[c.role, c.industry].filter(Boolean).join(', ') || dateOf(c.at)}</T></View><TextButton title="Remove" onPress={() => void remove('connection', c.id)} /></Row>
      ))}
      <Sheet open={writing} title="Intro note" onClose={() => setWriting(false)}><IntroForm sent={people.length} at={stampFor(period, now)} onDone={() => setWriting(false)} /></Sheet>
    </>
  );
}

function IntroForm({ sent, at, onDone }: { sent: number; at: number; onDone: () => void }) {
  const s = useSettings();
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [industry, setIndustry] = useState('Fintech');
  const [interest, setInterest] = useState('');
  const [variant, setVariant] = useState(0);
  const [own, setOwn] = useState<string | null>(null);
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => void getAiKey().then((k) => setAi(!!k)), []);
  const about = { name, role, industry, interest, me: s.name };
  const note = own ?? introNote(about, variant);
  const fresh = <A,>(f: (a: A) => void) => (a: A) => (f(a), setOwn(null));
  const claude = async () => {
    setBusy(true);
    setProblem(null);
    try {
      setOwn(await writeIntro(about));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Try again in a moment.');
    }
    setBusy(false);
  };
  return (
    <>
      <Field label="Their name" value={name} onChangeText={fresh(setName)} maxLength={60} />
      <Field label="Their role" value={role} onChangeText={fresh(setRole)} maxLength={60} placeholder="product manager" autoCapitalize="none" />
      <View style={{ gap: 6 }}><T kind="small">Industry</T><Choice options={FIELDS} value={industry} onChange={fresh(setIndustry)} /></View>
      <Field label="Something you share" value={interest} onChangeText={fresh(setInterest)} maxLength={80} placeholder="mobile payments" autoCapitalize="none" />
      <Field label={`Your note, ${note.length} of ${NOTE_LIMIT} characters`} multiline value={note} onChangeText={setOwn} maxLength={NOTE_LIMIT} />
      <Row wrap><TextButton title="Try another" onPress={() => (setVariant((v) => v + 1), setOwn(null))} />{ai && <TextButton title={busy ? 'Claude is writing...' : 'Write with Claude'} disabled={busy} onPress={() => void claude()} />}</Row>
      {problem && <T kind="strong">{problem}</T>}
      {ai && <T kind="small">Claude sees only the details above.</T>}
      <T kind="small">Press and hold the note to copy it.</T>
      <Ribbon small color={C.pastel} title="Open LinkedIn" onPress={() => void Linking.openURL('https://www.linkedin.com/mynetwork/grow/')} />
      <Ribbon title="Mark as sent" onPress={() => void save('connection', { id: newId(), name: name.trim(), role: role.trim(), industry, note, at }).then(() => {
        onDone();
        if (sent + 1 === s.connectTarget) celebrate('letter', `${s.connectTarget} hellos sent!`);
        else cue('done');
      })} />
    </>
  );
}

function Clubs({ period, now }: PageProps) {
  const s = useSettings();
  const all = useAll('meeting');
  const mine = all.filter((m) => inPeriod(period, m.at)).sort((a, b) => b.at - a.at);
  const [adding, setAdding] = useState(false);
  const [club, setClub] = useState(s.clubs[0] ?? 'Club');
  const [note, setNote] = useState('');
  const week = periodOf('weekly', now);
  const thisWeek = all.some((m) => inPeriod(week, m.at));
  // Whole weeks of this period that have started, and how many had at least one meeting.
  const weeks = (() => {
    let total = 0;
    let kept = 0;
    for (let p = periodOf('weekly', period.start); +p.start < +period.end && +p.start <= +now; p = periodOf('weekly', p.end)) {
      total++;
      if (all.some((m) => inPeriod(p, m.at))) kept++;
    }
    return { total, kept };
  })();
  return (
    <>
      <Heading action="Log a meeting" onAction={() => setAdding(true)}>Club meetings</Heading>
      <Cut edge="stamp" pad={18} fill={C.cream}>
        <Row gap={12}>
          <Bloom on={period.tf === 'weekly' ? mine.length > 0 : thisWeek} size={52} />
          <View style={{ flex: 1 }}>
            <T kind="title">{period.tf === 'weekly' ? (mine.length ? 'You showed up' : 'One meeting to go') : `${weeks.kept} of ${weeks.total} weeks`}</T>
            <T kind="small">{period.tf === 'weekly' ? 'At least one meeting a week.' : 'with at least one meeting'}</T>
          </View>
        </Row>
        {mine.slice(0, 8).map((m) => <Row key={m.id} between style={{ marginTop: 8 }}><View style={{ flex: 1 }}><T kind="strong">{m.club}</T><T kind="small">{dateOf(m.at)}{m.note ? `. ${m.note}` : ''}</T></View><TextButton title="Remove" onPress={() => void remove('meeting', m.id)} /></Row>)}
      </Cut>
      <Sheet open={adding} title="Log a meeting" onClose={() => setAdding(false)}>
        <Choice options={s.clubs.length ? s.clubs : ['Club']} value={club} onChange={setClub} />
        <Field label="What happened?" multiline value={note} onChangeText={setNote} maxLength={300} />
        <Ribbon title="Save" onPress={() => void save('meeting', { id: newId(), club, note: note.trim(), at: stampFor(period, now) }).then(() => {
          setAdding(false);
          setNote('');
          if (thisWeek) cue('done');
          else celebrate('heart', 'You showed up this week!');
        })} />
      </Sheet>
    </>
  );
}

function PostCard({ period, now }: PageProps) {
  const posts = useAll('post').sort((a, b) => b.at - a.at);
  const [n, setN] = useState(() => dayDiff(new Date(2026, 0, 1), now));
  const [topic, setTopic] = useState('');
  const due = nextPostDue(posts[0]?.at, now);
  const days = dayDiff(now, due);
  return (
    <>
      <Heading>Fortnightly post</Heading>
      <Cut fill={C.butter} seed={6} tilt={-0.6}>
        <Tape />
        <T kind="small" color={C.burgundy}>{!posts.length ? 'Your first post' : days > 0 ? `Next one in ${days} ${days === 1 ? 'day' : 'days'}, on ${dateOf(+due)}` : days === 0 ? 'Due today' : `${-days} ${days === -1 ? 'day' : 'days'} late, and still worth writing`}</T>
        <T kind="hand" style={{ fontSize: 22, lineHeight: 26, marginVertical: 8 }}>{postPrompt(n)}</T>
        <TextButton title="Another prompt" onPress={() => setN((x) => x + 1)} />
      </Cut>
      <View style={{ marginTop: 14, gap: 8 }}>
        <Field label="What did you post about?" value={topic} onChangeText={setTopic} maxLength={100} />
        <Ribbon small title="I posted it" onPress={() => void save('post', { id: newId(), topic: topic.trim() || postPrompt(n), at: stampFor(period, now) }).then(() => (setTopic(''), void refreshReminders(), celebrate('star', `Posted! See you in ${POST_EVERY_DAYS} days.`)))} />
      </View>
      {posts.filter((p) => inPeriod(period, p.at)).slice(0, 6).map((p) => <Row key={p.id} between><View style={{ flex: 1 }}><T kind="strong">{p.topic}</T><T kind="small">{dateOf(p.at)}</T></View><TextButton title="Remove" onPress={() => void remove('post', p.id).then(refreshReminders)} /></Row>)}
    </>
  );
}

function Picnics({ period, now }: PageProps) {
  const s = useSettings();
  const all = useAll('picnic').sort((a, b) => b.at - a.at);
  const [adding, setAdding] = useState(false);
  const inside = inPeriod(period, now) ? now : period.start;
  const sem = semesterOf(inside);
  const count = all.filter((p) => p.at >= +sem.start && p.at < +sem.end).length;
  const shown = all.filter((p) => inPeriod(period, p.at));
  return (
    <>
      <Heading>Semester picnics</Heading>
      <Row gap={12}>
        <Sticker name="basket" size={92} tilt={-4} />
        <View style={{ flex: 1 }}>
          <T kind="display">{count} of {s.picnicTarget}</T>
          <T kind="small">{sem.label} semester</T>
          <Ribbon small title="Add a memory" onPress={() => setAdding(true)} style={{ marginTop: 6 }} />
        </View>
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18, marginTop: 18 }}>
        {shown.map((p, i) => <Polaroid key={p.id} picnic={p} tilt={i % 2 ? 2 : -2} />)}
      </View>
      <Sheet open={adding} title="Picnic memory" onClose={() => setAdding(false)}><PicnicForm at={+inside} onDone={() => {
        setAdding(false);
        if (count + 1 === s.picnicTarget) celebrate('basket', 'Picnic goal reached!');
        else cue('done');
      }} /></Sheet>
    </>
  );
}

function Polaroid({ picnic: p, tilt }: { picnic: Picnic; tilt: number }) {
  const [uri, setUri] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (p.photoId) void photoUri(p.photoId).then(setUri);
  }, [p.photoId]);
  const erase = async () => {
    if (p.photoId) await removeBlob(p.photoId);
    await remove('picnic', p.id);
  };
  const image = uri ? <Image source={{ uri }} accessibilityLabel={`Photo from ${p.title}`} style={{ width: '100%', aspectRatio: 1, borderRadius: 2 }} /> : <View style={{ width: '100%', aspectRatio: 1, backgroundColor: C.sage, alignItems: 'center', justifyContent: 'center' }}><Sticker name="basket" size={66} /></View>;
  return (
    <View style={{ width: '47%' }}>
      <Press onPress={() => setOpen(true)} label={`Open ${p.title}`}>
        <Cut edge="plain" fill="#fff" pad={9} tilt={tilt}>{image}<T kind="hand" center numberOfLines={2} style={{ marginTop: 6 }}>{p.title}</T></Cut>
      </Press>
      <Sheet open={open} title={p.title} onClose={() => setOpen(false)}>
        {image}
        <T kind="small">{dateOf(p.at)}{p.place ? `, ${p.place}` : ''}</T>
        {p.memory ? <T>{p.memory}</T> : null}
        <TextButton title="Delete memory" onPress={() => void erase()} />
      </Sheet>
    </View>
  );
}

function PicnicForm({ at, onDone }: { at: number; onDone: () => void }) {
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [memory, setMemory] = useState('');
  const [photoId, setPhoto] = useState<string>();
  const [problem, setProblem] = useState<string | null>(null);
  const kept = photoId !== undefined;
  const pick = async () => {
    try {
      const id = await pickPhoto();
      if (id) setPhoto((old) => (old && void removeBlob(old), id));
    } catch {
      setProblem('That photo could not be added.');
    }
  };
  return (
    <>
      <Field label="Who or what was it?" value={title} onChangeText={setTitle} maxLength={60} placeholder="Karura with the Rotaract crew" />
      <Field label="Where" value={place} onChangeText={setPlace} maxLength={60} />
      <Field label="What do you want to remember?" multiline value={memory} onChangeText={setMemory} maxLength={1000} />
      {Platform.OS !== 'web' && <Ribbon small color={C.pastel} title={kept ? 'Photo added. Swap it' : 'Add a photo'} onPress={() => void pick()} />}
      {problem && <T kind="strong">{problem}</T>}
      <Ribbon title="Stick it in" disabled={!title.trim()} onPress={() => void save('picnic', { id: newId(), title: title.trim(), place: place.trim(), memory: memory.trim(), photoId, at }).then(onDone)} />
    </>
  );
}

const KIND: Record<Reading['kind'], string> = { paper: 'Paper', book: 'Book', talk: 'TED Talk', article: 'Article' };

function ReadingList({ period }: PageProps) {
  const all = useAll('reading');
  const next = all.filter((r) => !r.finishedAt).sort((a, b) => a.addedAt - b.addedAt);
  const done = all.filter((r) => r.finishedAt && inPeriod(period, r.finishedAt));
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<Reading['kind']>('paper');
  const [field, setField] = useState(FIELDS[0]!);
  const [finishing, setFinishing] = useState<Reading | null>(null);
  const [take, setTake] = useState('');
  return (
    <>
      <Heading action="Add one" onAction={() => setAdding(true)}>Tech horizon</Heading>
      {next.length + done.length === 0 && <Empty sticker="cap" title="Nothing on the shelf" body="Line up a paper, a book or a TED Talk for Saturday." />}
      {next.slice(0, 5).map((r) => (
        <Row key={r.id} gap={10} style={{ minHeight: 56, paddingVertical: 6 }}>
          <Press quiet onPress={() => (setTake(''), setFinishing(r))} label={`Finish ${r.title}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Bloom on={false} /></Press>
          <View style={{ flex: 1 }}><T kind="strong">{r.title}</T><Row gap={5} style={{ marginTop: 4 }}><Tag title={KIND[r.kind]} /><Tag title={r.field} color={C.sage} /></Row></View>
          <TextButton title="Remove" onPress={() => void remove('reading', r.id)} />
        </Row>
      ))}
      {next.length > 5 && <T kind="small">and {next.length - 5} more waiting</T>}
      {done.length > 0 && <T kind="hand" style={{ marginTop: 10 }}>{done.length} finished {period.tf === 'daily' ? 'today' : 'in this time'}</T>}
      {done.map((r) => <View key={r.id} style={{ paddingVertical: 4 }}><T kind="strong">{r.title}</T>{r.takeaway ? <T kind="small">{r.takeaway}</T> : null}</View>)}
      <Sheet open={adding} title="Add to the shelf" onClose={() => setAdding(false)}>
        <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
        <Row wrap gap={8}>{(Object.keys(KIND) as Reading['kind'][]).map((k) => <Chip key={k} title={KIND[k]} on={k === kind} onPress={() => setKind(k)} />)}</Row>
        <Choice options={FIELDS} value={field} onChange={setField} />
        <Ribbon title="Add" disabled={!title.trim()} onPress={() => void save('reading', { id: newId(), title: title.trim(), kind, field, addedAt: Date.now() }).then(() => (setTitle(''), setAdding(false)))} />
      </Sheet>
      <Sheet open={!!finishing} title="Finished it" onClose={() => setFinishing(null)}>
        <T kind="strong">{finishing?.title}</T>
        <Field label="One line worth keeping" value={take} onChangeText={setTake} maxLength={200} multiline />
        <Ribbon title="Done" onPress={() => { if (finishing) void save('reading', { ...finishing, finishedAt: Date.now(), takeaway: take.trim() || undefined }).then(() => (setFinishing(null), celebrate('cap', 'One more idea in your head!'))); }} />
      </Sheet>
    </>
  );
}

export function useSocialGlance({ period }: PageProps) {
  const s = useSettings();
  const c = useAll('connection').filter((x) => inPeriod(period, x.at)).length;
  const m = useAll('meeting').filter((x) => inPeriod(period, x.at)).length;
  return { big: period.tf === 'daily' ? `${c}/${s.connectTarget}` : String(c), small: `hellos, ${m} ${m === 1 ? 'meeting' : 'meetings'}` };
}
