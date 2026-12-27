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
import { Planned } from '../ui/Entries';
import { Button, Card, Check, Chip, Choice, DeleteButton, Empty, Field, Heading, Hero, Item, Press, Row, Steps, T, TextButton } from '../ui/kit';
import { Split } from '../ui/layout';
import type { PageProps } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { Icon } from '../ui/Icon';
import { C } from '../ui/theme';

type Part = 'clubs' | 'post' | 'picnics' | 'reading';
/** What each timeframe shows under the connection count. Anything left out lives on the other pages. */
const ORDER: Record<Timeframe, Part[]> = {
  daily: ['reading'],
  weekly: ['clubs', 'reading'],
  biweekly: ['post', 'clubs'],
  monthly: ['picnics', 'clubs', 'reading'],
  yearly: ['picnics', 'clubs', 'post', 'reading'],
};
const PARTS: Record<Part, (p: PageProps) => ReactNode> = {
  clubs: (p) => <Clubs {...p} />, post: (p) => <PostCard {...p} />, picnics: (p) => <Picnics {...p} />, reading: (p) => <ReadingList {...p} />,
};
export function Social(p: PageProps) {
  // On a tablet the parts take turns, so the two columns stay close in height.
  const [first, ...rest] = ORDER[p.period.tf];
  const part = (k: Part) => <View key={k}>{PARTS[k](p)}</View>;
  return (
    <View>
      <Split a={<><Outreach {...p} /><Planned pillar="social" {...p} /></>} b={part(first!)} />
      {rest.length > 0 && <Split a={rest.filter((_, i) => i % 2 === 0).map(part)} b={rest.filter((_, i) => i % 2 === 1).map(part)} />}
    </View>
  );
}

const dateOf = (at: number) => `${new Date(at).getDate()} ${shortMonth(new Date(at).getMonth())}`;

function Outreach({ period, now }: PageProps) {
  const s = useSettings();
  const people = useAll('connection').filter((c) => inPeriod(period, c.at)).sort((a, b) => b.at - a.at);
  const [writing, setWriting] = useState(false);
  const daily = period.tf === 'daily';
  const quick = () => void save('connection', { id: newId(), name: '', role: '', industry: '', note: '', at: stampFor(period, now) }).then(() => {
    if (daily && people.length + 1 === s.connectTarget) celebrate(`All ${s.connectTarget} requests sent`);
    else cue('done');
  });
  return (
    <>
      <Hero label={daily ? 'LinkedIn requests today' : 'LinkedIn requests sent'} value={daily ? `${people.length} of ${s.connectTarget}` : String(people.length)} note={!daily ? undefined : people.length >= s.connectTarget ? 'All sent for today' : `${s.connectTarget - people.length} to go`}>
        {daily && <Steps label="Connection requests" value={people.length} max={s.connectTarget} />}
        {daily && <Row><Button icon="pen-line" title="Write a note" onPress={() => setWriting(true)} style={{ flex: 1 }} /><Button tone="light" icon="check" title="Sent one" onPress={quick} style={{ flex: 1 }} /></Row>}
      </Hero>
      {!daily && people.length > 0 && <View style={{ marginTop: 16 }}><Bars series={[{ name: 'Sent', color: C.camel }]} format={(n) => `${n} sent`} rows={bucketsOf(period).map((b) => ({ label: b.label, long: b.long, values: [people.filter((c) => c.at >= +b.start && c.at < +b.end).length] }))} /></View>}
      {people.filter((c) => c.name).slice(0, 6).map((c, i) => (
        <Item key={c.id} first={i === 0} icon="user" title={c.name} note={[c.role, c.industry].filter(Boolean).join(', ') || dateOf(c.at)} right={<TextButton title="Remove" color={C.soft} onPress={() => void remove('connection', c.id)} />} />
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
      <Button small tone="light" title="Open LinkedIn" onPress={() => void Linking.openURL('https://www.linkedin.com/mynetwork/grow/')} />
      <Button title="Mark as sent" onPress={() => void save('connection', { id: newId(), name: name.trim(), role: role.trim(), industry, note, at }).then(() => {
        onDone();
        if (sent + 1 === s.connectTarget) celebrate(`All ${s.connectTarget} requests sent`);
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
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1 }}>
          <T kind="title">{period.tf === 'weekly' ? (mine.length ? 'Done for this week' : 'One meeting to go') : `${weeks.kept} of ${weeks.total} weeks`}</T>
          <T kind="small">{period.tf === 'weekly' ? 'Your goal is one meeting a week.' : 'with at least one meeting'}</T>
        </View>
        <Check on={period.tf === 'weekly' ? mine.length > 0 : thisWeek} size={32} />
      </Card>
      {mine.slice(0, 8).map((m, i) => <Item key={m.id} first={i === 0} icon="users" title={m.club} note={`${dateOf(m.at)}${m.note ? `. ${m.note}` : ''}`} right={<TextButton title="Remove" color={C.soft} onPress={() => void remove('meeting', m.id)} />} />)}
      <Sheet open={adding} title="Log a meeting" onClose={() => setAdding(false)}>
        <Choice options={s.clubs.length ? s.clubs : ['Club']} value={club} onChange={setClub} />
        <Field label="What happened?" multiline value={note} onChangeText={setNote} maxLength={300} />
        <Button title="Save" onPress={() => void save('meeting', { id: newId(), club, note: note.trim(), at: stampFor(period, now) }).then(() => {
          setAdding(false);
          setNote('');
          if (thisWeek) cue('done');
          else celebrate('Meeting logged for this week');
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
      <Card style={{ gap: 6 }}>
        <T kind="small" color={C.soft}>{!posts.length ? 'Your first post' : days > 0 ? `Next one in ${days} ${days === 1 ? 'day' : 'days'}, on ${dateOf(+due)}` : days === 0 ? 'Due today' : `${-days} ${days === -1 ? 'day' : 'days'} late`}</T>
        <T kind="title">{postPrompt(n)}</T>
        <TextButton title="Another prompt" onPress={() => setN((x) => x + 1)} />
      </Card>
      <View style={{ marginTop: 14, gap: 8 }}>
        <Field label="What did you post about?" value={topic} onChangeText={setTopic} maxLength={100} />
        <Button small tone="light" icon="check" title="I posted it" onPress={() => void save('post', { id: newId(), topic: topic.trim() || postPrompt(n), at: stampFor(period, now) }).then(() => (setTopic(''), void refreshReminders(), celebrate(`Posted. Next one in ${POST_EVERY_DAYS} days`)))} />
      </View>
      {posts.filter((p) => inPeriod(period, p.at)).slice(0, 6).map((p, i) => <Item key={p.id} first={i === 0} icon="send" title={p.topic} note={dateOf(p.at)} right={<TextButton title="Remove" color={C.soft} onPress={() => void remove('post', p.id).then(refreshReminders)} />} />)}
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
      <Heading>Picnics</Heading>
      <Card style={{ gap: 12 }}>
        <View><T kind="title">{count} of {s.picnicTarget} this semester</T><T kind="small">{sem.label}</T></View>
        <Steps label="Picnics this semester" value={count} max={s.picnicTarget} color={C.champagne} />
        <Button small tone="light" icon="plus" title="Add a picnic" onPress={() => setAdding(true)} />
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16, marginTop: shown.length ? 16 : 0 }}>
        {shown.map((p) => <Photo key={p.id} picnic={p} />)}
      </View>
      <Sheet open={adding} title="Add a picnic" onClose={() => setAdding(false)}><PicnicForm at={+inside} onDone={() => {
        setAdding(false);
        if (count + 1 === s.picnicTarget) celebrate('Picnic goal reached');
        else cue('done');
      }} /></Sheet>
    </>
  );
}

function Photo({ picnic: p }: { picnic: Picnic }) {
  const [uri, setUri] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (p.photoId) void photoUri(p.photoId).then(setUri);
  }, [p.photoId]);
  const erase = async () => {
    if (p.photoId) await removeBlob(p.photoId);
    await remove('picnic', p.id);
  };
  const image = uri ? <Image source={{ uri }} accessibilityLabel={`Photo from ${p.title}`} style={{ width: '100%', aspectRatio: 1, borderRadius: 14 }} /> : <View style={{ width: '100%', aspectRatio: 1, borderRadius: 14, backgroundColor: C.parchment, alignItems: 'center', justifyContent: 'center' }}><Icon name="trees" size={40} color={C.soft} /></View>;
  return (
    <View style={{ width: '48.5%' }}>
      <Press onPress={() => setOpen(true)} label={`Open ${p.title}`}>
        {image}<T kind="strong" numberOfLines={2} style={{ marginTop: 8 }}>{p.title}</T><T kind="small">{dateOf(p.at)}</T>
      </Press>
      <Sheet open={open} title={p.title} onClose={() => setOpen(false)}>
        {image}
        <T kind="small">{dateOf(p.at)}{p.place ? `, ${p.place}` : ''}</T>
        {p.memory ? <T>{p.memory}</T> : null}
        <DeleteButton title="Delete picnic" onDelete={() => void erase()} />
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
      {Platform.OS !== 'web' && <Button small tone="light" title={kept ? 'Photo added. Swap it' : 'Add a photo'} onPress={() => void pick()} />}
      {problem && <T kind="strong">{problem}</T>}
      <Button title="Save" disabled={!title.trim()} onPress={() => void save('picnic', { id: newId(), title: title.trim(), place: place.trim(), memory: memory.trim(), photoId, at }).then(onDone)} />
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
      <Heading action="Add one" onAction={() => setAdding(true)}>Reading list</Heading>
      {next.length + done.length === 0 && <Empty title="Nothing to read yet" body="Add a paper, a book or a TED Talk for Saturday." />}
      {next.slice(0, 5).map((r, i) => (
        <Row key={r.id} gap={8} style={{ minHeight: 64, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
          <Press quiet onPress={() => (setTake(''), setFinishing(r))} label={`Finish ${r.title}`} style={{ width: 44, height: 44, marginLeft: -9, alignItems: 'center', justifyContent: 'center' }}><Check on={false} /></Press>
          <View style={{ flex: 1 }}><T kind="strong">{r.title}</T><T kind="small">{KIND[r.kind]} · {r.field}</T></View>
          <TextButton title="Remove" color={C.soft} onPress={() => void remove('reading', r.id)} />
        </Row>
      ))}
      {next.length > 5 && <T kind="small">and {next.length - 5} more waiting</T>}
      {done.length > 0 && <T kind="small" style={{ marginTop: 14 }}>{done.length} finished {period.tf === 'daily' ? 'today' : 'in this time'}</T>}
      {done.map((r) => <View key={r.id} style={{ paddingVertical: 4 }}><T kind="strong">{r.title}</T>{r.takeaway ? <T kind="small">{r.takeaway}</T> : null}</View>)}
      <Sheet open={adding} title="Add to reading list" onClose={() => setAdding(false)}>
        <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
        <Row wrap gap={8}>{(Object.keys(KIND) as Reading['kind'][]).map((k) => <Chip key={k} title={KIND[k]} on={k === kind} onPress={() => setKind(k)} />)}</Row>
        <Choice options={FIELDS} value={field} onChange={setField} />
        <Button title="Add" disabled={!title.trim()} onPress={() => void save('reading', { id: newId(), title: title.trim(), kind, field, addedAt: Date.now() }).then(() => (setTitle(''), setAdding(false)))} />
      </Sheet>
      <Sheet open={!!finishing} title="Finished it" onClose={() => setFinishing(null)}>
        <T kind="strong">{finishing?.title}</T>
        <Field label="One line worth keeping" value={take} onChangeText={setTake} maxLength={200} multiline />
        <Button title="Done" onPress={() => { if (finishing) void save('reading', { ...finishing, finishedAt: Date.now(), takeaway: take.trim() || undefined }).then(() => (setFinishing(null), celebrate('Finished and saved'))); }} />
      </Sheet>
    </>
  );
}

export function useSocialGlance({ period }: PageProps) {
  const s = useSettings();
  const c = useAll('connection').filter((x) => inPeriod(period, x.at)).length;
  const m = useAll('meeting').filter((x) => inPeriod(period, x.at)).length;
  return { big: period.tf === 'daily' ? `${c}/${s.connectTarget}` : String(c), small: `requests, ${m} ${m === 1 ? 'meeting' : 'meetings'}` };
}
