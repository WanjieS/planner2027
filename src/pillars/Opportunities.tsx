import { useState } from 'react';
import { Linking, View } from 'react-native';
import { deleteOpportunity, saveOpportunity } from '../data/planner';
import { settings, useAll, useSettings } from '../data/store';
import { type Opportunity, OPPORTUNITY_KINDS, OPPORTUNITY_STAGES, type OpportunityStage } from '../data/types';
import { keepOpen } from '../lib/hold';
import { newId } from '../lib/id';
import { kindOf, lookUpTitle, siteOf, webLink } from '../lib/links';
import { addDays, dayDiff, dayKey, fromDayKey, shortMonth } from '../lib/time';
import { cue } from '../platform/feedback';
import { askToNotify } from '../platform/notify';
import { celebrate } from '../ui/Celebrate';
import { DatePick } from '../ui/DatePick';
import { Planned } from '../ui/Entries';
import { Button, Card, Chip, Choice, DeleteButton, Empty, Field, Heading, Hero, Press, Row, T, Tag, TextButton } from '../ui/kit';
import { Split } from '../ui/layout';
import { go, type PageProps } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { C } from '../ui/theme';

const STAGE: Record<OpportunityStage, string> = { saved: 'Saved', applied: 'Applied', interviewing: 'Interviewing', won: 'Offer / Won' };
const KIND: Record<Opportunity['kind'], string> = { job: 'Job', internship: 'Internship', hackathon: 'Hackathon', scholarship: 'Scholarship', leadership: 'Leadership' };
const short = (k: string) => `${fromDayKey(k).getDate()} ${shortMonth(fromDayKey(k).getMonth())}`;
export const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

const byDate = (a: Opportunity, b: Opportunity) => (a.deadline ?? '9').localeCompare(b.deadline ?? '9') || b.createdAt - a.createdAt;
const where = (o: Opportunity) => o.org || siteOf(o.link);
function applyBy(o: Opportunity): string {
  if (!o.deadline || o.stage !== 'saved') return '';
  const d = dayDiff(new Date(), fromDayKey(o.deadline));
  return d < 0 ? `Was for ${short(o.deadline)}` : d === 0 ? 'Apply today' : d === 1 ? 'Apply by tomorrow' : `Apply by ${short(o.deadline)}`;
}
const open = (url: string) => void Linking.openURL(url).catch(() => {});

/** Reminders need the phone's permission, so it is asked for when the first date is set, not before. */
async function canRemind(o: Pick<Opportunity, 'deadline' | 'stage'>) {
  return !o.deadline || o.stage !== 'saved' || !settings().reminders.apply || (await keepOpen(askToNotify).catch(() => false));
}

export function Opportunities(p: PageProps) {
  const all = useAll('opportunity');
  const today = dayKey(p.now);
  const saved = all.filter((o) => o.stage === 'saved' && o.deadline).sort(byDate);
  const due = saved.filter((o) => o.deadline === today);
  const missed = saved.filter((o) => o.deadline! < today);
  const next = saved.find((o) => o.deadline! > today);
  return (
    <View>
      <Hero label="To apply to today" value={String(due.length)} note={due.length ? 'Send it before the day ends' : next ? `Next is ${short(next.deadline!)}` : 'Nothing is waiting today'} />
      <Split
        a={<>
          <AddLink now={p.now} />
          <Todo title="Apply today" list={due} />
          <Todo title="Day has passed" list={missed} missed today={today} />
          <Planned pillar="opps" {...p} />
        </>}
        b={<Pipeline now={p.now} skip={new Set([...due, ...missed].map((o) => o.id))} />}
      />
    </View>
  );
}

/* ---------- a link in, a reminder out ---------- */

function AddLink({ now }: { now: Date }) {
  const s = useSettings();
  const today = dayKey(now);
  const tomorrow = dayKey(addDays(now, 1));
  const [text, setText] = useState('');
  const [day, setDay] = useState<string | undefined>(today);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const add = async () => {
    const link = webLink(text);
    if (!link) return setNote({ text: 'That does not look like a web address.', bad: true });
    setBusy(true);
    const title = await lookUpTitle(link);
    const o: Opportunity = { id: newId(), title, org: '', kind: kindOf(`${title} ${link}`), stage: 'saved', deadline: day, link, notes: '', createdAt: Date.now() };
    const allowed = await canRemind(o);
    await saveOpportunity(o);
    cue('done');
    setText('');
    setBusy(false);
    const { first, last } = s.applyHours;
    setNote(!day ? { text: 'Saved without a date, so there is no reminder.' }
      : !s.reminders.apply ? { text: 'Saved. Apply reminders are off in Settings.' }
      : !allowed ? { text: 'Saved, but notifications are off for BLOOM. Turn them on in your device settings.', bad: true }
      : day === today && now.getHours() >= last ? { text: 'Saved for today. There is little of the day left, so send it soon.' }
      : { text: `Saved. You will be reminded ${day === today ? 'today' : `on ${short(day)}`} at ${day === today && now.getHours() >= first ? '' : `${hourName(first)} and `}${hourName(last)} until you mark it applied.` });
  };
  return (
    <>
      <Heading>Add a link</Heading>
      <Card style={{ gap: 14 }}>
        <Field label="Link to the opportunity" value={text} onChangeText={(t) => (setText(t), setNote(null))} onSubmitEditing={() => text.trim() && void add()} autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="done" maxLength={1000} placeholder="https://" />
        <View style={{ gap: 8 }}>
          <T kind="micro">Apply by</T>
          <Row wrap gap={8}>
            <Chip title="Today" on={day === today} onPress={() => (setDay(today), setPicking(false))} />
            <Chip title="Tomorrow" on={day === tomorrow} onPress={() => (setDay(tomorrow), setPicking(false))} />
            <Chip title={day && day !== today && day !== tomorrow ? short(day) : 'Pick a day'} on={!!day && day !== today && day !== tomorrow} onPress={() => setPicking(!picking)} />
            <Chip title="No date" on={!day} onPress={() => (setDay(undefined), setPicking(false))} />
          </Row>
          {picking && <DatePick value={day ?? today} onPick={(k) => (setDay(k), setPicking(false))} />}
        </View>
        <Button title={busy ? 'Reading the page...' : 'Save'} disabled={busy || !text.trim()} onPress={() => void add()} />
        {note && <T kind="small" color={note.bad ? C.oxblood : C.soft} accessibilityLiveRegion="polite">{note.text}</T>}
      </Card>
    </>
  );
}

function Todo({ title, list, missed, today }: { title: string; list: Opportunity[]; missed?: boolean; today?: string }) {
  const { open: edit, sheet } = useOpportunitySheet();
  const applied = async (o: Opportunity) => {
    await saveOpportunity({ ...o, stage: 'applied' });
    if (!missed && list.length === 1) celebrate('Everything for today is sent');
    else cue('done');
  };
  if (!list.length) return sheet;
  return (
    <>
      <Heading>{title}</Heading>
      <View style={{ gap: 10 }}>
        {list.map((o) => (
          <Card key={o.id} pad={16} style={{ borderColor: missed ? C.line : C.champagne, gap: 10 }}>
            <Press onPress={() => edit(o)} label={`Edit ${o.title}`} give={0.99}>
              <T kind="strong">{o.title}</T>
              <T kind="small" color={missed ? C.oxblood : C.soft}>{[KIND[o.kind], where(o), missed && applyBy(o)].filter(Boolean).join(' · ')}</T>
            </Press>
            <Row gap={10}>
              {o.link ? <Button small title="Open link" onPress={() => open(o.link)} style={{ flex: 1 }} /> : null}
              <Button small tone="light" icon="check" title="Applied" onPress={() => void applied(o)} style={{ flex: 1 }} />
            </Row>
            {missed && <Row gap={20}><TextButton title="Move to today" onPress={() => void canRemind(o).then(() => saveOpportunity({ ...o, deadline: today }))} /><TextButton title="Let go" color={C.soft} onPress={() => void deleteOpportunity(o.id)} /></Row>}
          </Card>
        ))}
      </View>
      {sheet}
    </>
  );
}

/* ---------- the pipeline ---------- */

function useOpportunitySheet() {
  const [at, setAt] = useState<Opportunity | 'new' | null>(null);
  return { open: setAt, sheet: <Sheet open={at !== null} title={at === 'new' ? 'New opportunity' : 'Edit opportunity'} onClose={() => setAt(null)}>{at !== null && <OpportunityForm key={at === 'new' ? 'new' : at.id} o={at === 'new' ? null : at} onClose={() => setAt(null)} />}</Sheet> };
}

function OpportunityRow({ o, onOpen }: { o: Opportunity; onOpen: () => void }) {
  return (
    <Press onPress={onOpen} label={`${o.title}, ${where(o)}, ${STAGE[o.stage]}. Open`} give={0.99} style={{ minHeight: 60, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderColor: C.line }}>
      <View style={{ flex: 1 }}><T kind="strong" numberOfLines={2}>{o.title}</T><T kind="small" numberOfLines={2}>{[KIND[o.kind], where(o), applyBy(o)].filter(Boolean).join(' · ')}</T></View>
      <Tag title={STAGE[o.stage]} dot={o.stage === 'won' ? C.champagne : o.stage === 'saved' ? C.bone : C.oxblood} />
    </Press>
  );
}

/** Counts by stage, then the ones to apply to soonest. Shown on the Home Hub and the Career page. */
export function OpportunityCard() {
  const all = useAll('opportunity');
  const { open: edit, sheet } = useOpportunitySheet();
  const today = dayKey(new Date());
  const rank = (o: Opportunity) => (o.stage !== 'saved' ? 1 : o.deadline && o.deadline < today ? 2 : 0);
  const next = all.filter((o) => o.stage !== 'won').sort((a, b) => rank(a) - rank(b) || byDate(a, b)).slice(0, 3);
  return (
    <View style={{ marginTop: 34 }}>
      <Row between style={{ marginBottom: 8 }}><T kind="title" accessibilityRole="header">Opportunities</T><TextButton title="Add a link" onPress={() => go('opps')} /></Row>
      <Card style={{ paddingBottom: 6 }}>
        <View style={{ flexDirection: 'row', paddingBottom: 12 }}>
          {OPPORTUNITY_STAGES.map((s) => <View key={s} style={{ flex: 1 }}><T kind="display" center style={{ fontSize: 26, lineHeight: 30 }}>{all.filter((o) => o.stage === s).length}</T><T kind="small" center numberOfLines={1} style={{ fontSize: 11.5 }}>{STAGE[s]}</T></View>)}
        </View>
        {next.map((o) => <OpportunityRow key={o.id} o={o} onOpen={() => edit(o)} />)}
      </Card>
      {sheet}
    </View>
  );
}

function Pipeline({ now, skip }: { now: Date; skip: Set<string> }) {
  const all = useAll('opportunity');
  const [kind, setKind] = useState<Opportunity['kind'] | 'all'>('all');
  const { open: edit, sheet } = useOpportunitySheet();
  const list = all.filter((o) => !skip.has(o.id) && (kind === 'all' || o.kind === kind));
  const step = async (o: Opportunity) => {
    const stage = OPPORTUNITY_STAGES[OPPORTUNITY_STAGES.indexOf(o.stage) + 1]!;
    await saveOpportunity({ ...o, stage });
    if (stage === 'won') celebrate('Congratulations. You earned this one.');
    else cue('done');
  };
  return (
    <>
      <Heading action="+ Add by hand" onAction={() => edit('new')}>Your pipeline</Heading>
      <Choice options={['all', ...OPPORTUNITY_KINDS] as const} labels={{ all: 'All', ...KIND }} value={kind} onChange={setKind} />
      {all.length === 0 && <View style={{ marginTop: 16 }}><Empty title="Nothing saved yet" body="Keep jobs, internships, hackathons, scholarships and leadership roles here from first sight to offer." /></View>}
      {all.length > 0 && OPPORTUNITY_STAGES.map((stage, n) => {
        const mine = list.filter((o) => o.stage === stage).sort(byDate);
        return (
          <View key={stage} style={{ marginTop: 20 }}>
            <T kind="micro">{stage === 'saved' && skip.size ? 'Saved for later' : STAGE[stage]}, {mine.length}</T>
            {mine.length === 0 ? <T kind="small" style={{ paddingVertical: 8 }}>None here.</T> : (
              <View style={{ gap: 10, marginTop: 8 }}>
                {mine.map((o) => (
                  <Card key={o.id} pad={14}>
                    <Press onPress={() => edit(o)} label={`Edit ${o.title}`} give={0.99}>
                      <T kind="strong">{o.title}</T>
                      <T kind="small">{[KIND[o.kind], where(o)].filter(Boolean).join(' · ')}</T>
                      {applyBy(o) ? <T kind="small" color={dayDiff(now, fromDayKey(o.deadline!)) < 4 ? C.oxblood : C.soft}>{applyBy(o)}</T> : null}
                    </Press>
                    <Row wrap gap={20}>
                      {o.link ? <TextButton title="Open link" onPress={() => open(o.link)} /> : null}
                      {n < 3 && <TextButton title={`Move to ${STAGE[OPPORTUNITY_STAGES[n + 1]!].toLowerCase()}`} onPress={() => void step(o)} />}
                    </Row>
                  </Card>
                ))}
              </View>
            )}
          </View>
        );
      })}
      {sheet}
    </>
  );
}

function OpportunityForm({ o, onClose }: { o: Opportunity | null; onClose: () => void }) {
  const [title, setTitle] = useState(o?.title ?? '');
  const [org, setOrg] = useState(o?.org ?? '');
  const [kind, setKind] = useState<Opportunity['kind']>(o?.kind ?? 'internship');
  const [stage, setStage] = useState<OpportunityStage>(o?.stage ?? 'saved');
  const [deadline, setDeadline] = useState(o?.deadline);
  const [picking, setPicking] = useState(false);
  const [link, setLink] = useState(o?.link ?? '');
  const [notes, setNotes] = useState(o?.notes ?? '');
  const url = webLink(link);
  const submit = async () => {
    const next: Opportunity = { id: o?.id ?? newId(), title: title.trim(), org: org.trim(), kind, stage, deadline, link: url ?? '', notes: notes.trim(), createdAt: o?.createdAt ?? Date.now() };
    await canRemind(next);
    await saveOpportunity(next);
    if (stage === 'won' && o?.stage !== 'won') celebrate('Congratulations. You earned this one.');
    else cue('done');
    onClose();
  };
  return (
    <>
      <Field label="Role or programme" value={title} onChangeText={setTitle} maxLength={120} autoFocus={!o} />
      <Field label="Organisation" value={org} onChangeText={setOrg} maxLength={80} />
      <Choice options={OPPORTUNITY_KINDS} labels={KIND} value={kind} onChange={setKind} />
      <View style={{ gap: 6 }}><T kind="micro">Stage</T><Choice options={OPPORTUNITY_STAGES} labels={STAGE} value={stage} onChange={setStage} /></View>
      <View>
        <T kind="micro">Apply by</T>
        <Row gap={20}><TextButton title={deadline ? short(deadline) : 'Choose a day'} onPress={() => setPicking(!picking)} />{deadline && <TextButton title="Clear" color={C.soft} onPress={() => setDeadline(undefined)} />}</Row>
        {picking && <DatePick value={deadline ?? dayKey(new Date())} onPick={(k) => (setDeadline(k), setPicking(false))} />}
      </View>
      <Field label="Link" value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={1000} />
      {link.trim() && !url ? <T kind="small" color={C.oxblood}>That does not look like a web address.</T> : null}
      {url && o?.link ? <Row><TextButton title="Open link" onPress={() => open(url)} /></Row> : null}
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={3000} />
      <Button title="Save" disabled={!title.trim() || (!!link.trim() && !url)} onPress={() => void submit()} />
      {o && <DeleteButton title="Delete opportunity" onDelete={() => void deleteOpportunity(o.id).then(onClose)} />}
    </>
  );
}
