import { useState } from 'react';
import { Linking, View } from 'react-native';
import { setContentStage } from '../data/planner';
import { remove, save, useAll } from '../data/store';
import { type Content as Piece, CONTENT_STAGES, type ContentStage, type Opportunity, OPPORTUNITY_KINDS, OPPORTUNITY_STAGES, type OpportunityStage } from '../data/types';
import { newId } from '../lib/id';
import { FIELDS } from '../lib/outreach';
import { dayDiff, dayKey, fromDayKey, inPeriod, periodOf, shortMonth } from '../lib/time';
import { cue } from '../platform/feedback';
import { celebrate } from '../ui/Celebrate';
import { DatePick } from '../ui/DatePick';
import { Planned } from '../ui/Entries';
import { Button, Card, Choice, DeleteButton, Empty, Field, Heading, Hero, Press, Row, T, Tag, TextButton } from '../ui/kit';
import { go, type PageProps } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { C } from '../ui/theme';

const STAGE: Record<ContentStage, string> = { drafted: 'Drafted', scheduled: 'Scheduled', published: 'Published' };
const KIND: Record<Piece['kind'], string> = { linkedin: 'LinkedIn post', commentary: 'Tech commentary' };
const WON: Record<OpportunityStage, string> = { saved: 'Saved', applied: 'Applied', interviewing: 'Interviewing', won: 'Offer / Won' };
const OKIND: Record<Opportunity['kind'], string> = { job: 'Job', internship: 'Internship', hackathon: 'Hackathon', scholarship: 'Scholarship', leadership: 'Leadership' };
const short = (k: string) => `${fromDayKey(k).getDate()} ${shortMonth(fromDayKey(k).getMonth())}`;

export function Content(p: PageProps) {
  const pieces = useAll('content');
  const inTime = pieces.filter((c) => c.date && inPeriod(p.period, fromDayKey(c.date)));
  const out = inTime.filter((c) => c.stage === 'published').length;
  return (
    <View>
      <Hero label="Content published" value={String(out)} note={`${inTime.length - out} scheduled in this time, ${pieces.filter((c) => c.stage === 'drafted').length} in draft`} />
      <Planned pillar="content" {...p} />
      <Tracker />
      <Pipeline now={p.now} />
    </View>
  );
}

/* ---------- content ---------- */

function PieceRow({ c, first, onOpen }: { c: Piece; first: boolean; onOpen: () => void }) {
  return (
    <Press onPress={onOpen} label={`${c.title}, ${STAGE[c.stage]}. Open`} give={0.99} style={{ minHeight: 60, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: first ? 0 : 1, borderColor: C.line }}>
      <View style={{ flex: 1 }}><T kind="strong" numberOfLines={2}>{c.title}</T><T kind="small">{[c.field, c.date && short(c.date)].filter(Boolean).join(' · ')}</T></View>
      <Tag title={STAGE[c.stage]} dot={c.stage === 'published' ? C.obsidian : c.stage === 'scheduled' ? C.champagne : C.bone} />
    </Press>
  );
}

function usePieceSheet() {
  const [open, setOpen] = useState<Piece | 'new' | null>(null);
  const live = useAll('content').find((c) => typeof open === 'object' && c.id === open?.id);
  return { open: setOpen, sheet: <Sheet open={open !== null} title={open === 'new' ? 'New piece' : 'Edit piece'} onClose={() => setOpen(null)}>{open !== null && <PieceForm key={live?.id ?? 'new'} c={live ?? null} onClose={() => setOpen(null)} />}</Sheet> };
}

/** On the Home Hub: what is going out this week, and what is still in draft. */
export function ContentCard({ now }: { now: Date }) {
  const week = periodOf('weekly', now);
  const all = useAll('content');
  const list = all.filter((c) => (c.date ? inPeriod(week, fromDayKey(c.date)) : c.stage === 'drafted')).sort((a, b) => CONTENT_STAGES.indexOf(b.stage) - CONTENT_STAGES.indexOf(a.stage) || (a.date ?? '9').localeCompare(b.date ?? '9'));
  const { open, sheet } = usePieceSheet();
  return (
    <View style={{ marginTop: 34 }}>
      <Row between style={{ marginBottom: 8 }}><T kind="title" accessibilityRole="header">Content this week</T><TextButton title="Open tracker" onPress={() => go('content')} /></Row>
      <Card style={{ paddingVertical: 6 }}>
        {list.length === 0 ? <T kind="small" style={{ paddingVertical: 12 }}>Nothing drafted yet. One honest paragraph is enough to start.</T> : list.slice(0, 4).map((c, i) => <PieceRow key={c.id} c={c} first={i === 0} onOpen={() => open(c)} />)}
        <TextButton title="+ Add a piece" onPress={() => open('new')} />
      </Card>
      {sheet}
    </View>
  );
}

function Tracker() {
  const all = useAll('content');
  const [field, setField] = useState('All');
  const { open, sheet } = usePieceSheet();
  const list = all.filter((c) => field === 'All' || c.field === field);
  return (
    <>
      <Heading action="+ Add" onAction={() => open('new')}>Content tracker</Heading>
      <Choice options={['All', ...FIELDS]} value={field} onChange={setField} />
      {CONTENT_STAGES.map((stage) => {
        const mine = list.filter((c) => c.stage === stage).sort((a, b) => (stage === 'published' ? (b.date ?? '').localeCompare(a.date ?? '') : (a.date ?? '9').localeCompare(b.date ?? '9')));
        return (
          <View key={stage} style={{ marginTop: 20 }}>
            <T kind="micro">{STAGE[stage]}, {mine.length}</T>
            {mine.length === 0 ? <T kind="small" style={{ paddingVertical: 8 }}>None here.</T> : mine.slice(0, 20).map((c, i) => <PieceRow key={c.id} c={c} first={i === 0} onOpen={() => open(c)} />)}
          </View>
        );
      })}
      {sheet}
    </>
  );
}

function PieceForm({ c, onClose }: { c: Piece | null; onClose: () => void }) {
  const [title, setTitle] = useState(c?.title ?? '');
  const [kind, setKind] = useState<Piece['kind']>(c?.kind ?? 'linkedin');
  const [field, setField] = useState(c?.field ?? FIELDS[0]!);
  const [stage, setStage] = useState<ContentStage>(c?.stage ?? 'drafted');
  const [date, setDate] = useState(c?.date);
  const [notes, setNotes] = useState(c?.notes ?? '');
  const submit = async () => {
    const next: Piece = { id: c?.id ?? newId(), title: title.trim(), kind, field, stage, date: stage === 'drafted' ? undefined : (date ?? dayKey(new Date())), notes: notes.trim(), createdAt: c?.createdAt ?? Date.now() };
    await save('content', next);
    if (stage === 'published' || c?.stage === 'published') await setContentStage(next, stage);
    if (stage === 'published' && c?.stage !== 'published') celebrate('Published');
    else cue('done');
    onClose();
  };
  const erase = async () => {
    if (!c) return;
    // Clears the post log that came from it as well.
    if (c.stage === 'published') await setContentStage(c, 'drafted');
    await remove('content', c.id);
    onClose();
  };
  return (
    <>
      <Field label="Working title" value={title} onChangeText={setTitle} maxLength={120} autoFocus={!c} />
      <Choice options={['linkedin', 'commentary'] as const} labels={KIND} value={kind} onChange={setKind} />
      <Choice options={FIELDS} value={field} onChange={setField} />
      <Field label="Draft" value={notes} onChangeText={setNotes} multiline maxLength={6000} style={{ minHeight: 130 }} />
      <View style={{ gap: 6 }}><T kind="micro">Stage</T><Choice options={CONTENT_STAGES} labels={STAGE} value={stage} onChange={setStage} /></View>
      {stage === 'scheduled' && <DatePick value={date ?? dayKey(new Date())} onPick={setDate} />}
      <Button title="Save" disabled={!title.trim()} onPress={() => void submit()} />
      {c && <DeleteButton title="Delete piece" onDelete={() => void erase()} />}
    </>
  );
}

/* ---------- opportunities ---------- */

function useOpportunitySheet() {
  const [open, setOpen] = useState<Opportunity | 'new' | null>(null);
  return { open: setOpen, sheet: <Sheet open={open !== null} title={open === 'new' ? 'New opportunity' : 'Edit opportunity'} onClose={() => setOpen(null)}>{open !== null && <OpportunityForm key={open === 'new' ? 'new' : open.id} o={open === 'new' ? null : open} onClose={() => setOpen(null)} />}</Sheet> };
}

const byDeadline = (a: Opportunity, b: Opportunity) => (a.deadline ?? '9').localeCompare(b.deadline ?? '9') || b.createdAt - a.createdAt;
function closing(o: Opportunity): string {
  if (!o.deadline || o.stage !== 'saved') return '';
  const d = dayDiff(new Date(), fromDayKey(o.deadline));
  return d < 0 ? `Closed ${short(o.deadline)}` : d === 0 ? 'Closes today' : d === 1 ? 'Closes tomorrow' : d < 8 ? `Closes in ${d} days` : `Closes ${short(o.deadline)}`;
}

function OpportunityRow({ o, first, onOpen }: { o: Opportunity; first: boolean; onOpen: () => void }) {
  return (
    <Press onPress={onOpen} label={`${o.title}, ${o.org}, ${WON[o.stage]}. Open`} give={0.99} style={{ minHeight: 60, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: first ? 0 : 1, borderColor: C.line }}>
      <View style={{ flex: 1 }}><T kind="strong" numberOfLines={2}>{o.title}</T><T kind="small" numberOfLines={2}>{[OKIND[o.kind], o.org, closing(o)].filter(Boolean).join(' · ')}</T></View>
      <Tag title={WON[o.stage]} dot={o.stage === 'won' ? C.champagne : o.stage === 'saved' ? C.bone : C.oxblood} />
    </Press>
  );
}

/** Counts by stage, then the ones closing soonest. Shown on the Home Hub and the Career page. */
export function OpportunityCard() {
  const all = useAll('opportunity');
  const { open, sheet } = useOpportunitySheet();
  const next = all.filter((o) => o.stage !== 'won').sort(byDeadline).slice(0, 3);
  return (
    <View style={{ marginTop: 34 }}>
      <Row between style={{ marginBottom: 8 }}><T kind="title" accessibilityRole="header">Opportunities</T><TextButton title="Open pipeline" onPress={() => go('content')} /></Row>
      <Card style={{ paddingBottom: 6 }}>
        <View style={{ flexDirection: 'row', paddingBottom: 12 }}>
          {OPPORTUNITY_STAGES.map((s) => <View key={s} style={{ flex: 1 }}><T kind="display" center style={{ fontSize: 26, lineHeight: 30 }}>{all.filter((o) => o.stage === s).length}</T><T kind="small" center numberOfLines={1} style={{ fontSize: 11.5 }}>{WON[s]}</T></View>)}
        </View>
        {next.map((o) => <OpportunityRow key={o.id} o={o} first={false} onOpen={() => open(o)} />)}
        <TextButton title="+ Add an opportunity" onPress={() => open('new')} />
      </Card>
      {sheet}
    </View>
  );
}

function Pipeline({ now }: { now: Date }) {
  const all = useAll('opportunity');
  const [kind, setKind] = useState<Opportunity['kind'] | 'all'>('all');
  const { open, sheet } = useOpportunitySheet();
  const list = all.filter((o) => kind === 'all' || o.kind === kind);
  const step = async (o: Opportunity) => {
    const stage = OPPORTUNITY_STAGES[OPPORTUNITY_STAGES.indexOf(o.stage) + 1]!;
    await save('opportunity', { ...o, stage });
    if (stage === 'won') celebrate('Congratulations. You earned this one.');
    else cue('done');
  };
  return (
    <>
      <Heading action="+ Add" onAction={() => open('new')}>Career pipeline</Heading>
      <Choice options={['all', ...OPPORTUNITY_KINDS] as const} labels={{ all: 'All', ...OKIND }} value={kind} onChange={setKind} />
      {all.length === 0 && <View style={{ marginTop: 16 }}><Empty title="Nothing saved yet" body="Keep jobs, internships, hackathons, scholarships and leadership roles here from first sight to offer." /></View>}
      {all.length > 0 && OPPORTUNITY_STAGES.map((stage, n) => {
        const mine = list.filter((o) => o.stage === stage).sort(byDeadline);
        return (
          <View key={stage} style={{ marginTop: 20 }}>
            <T kind="micro">{WON[stage]}, {mine.length}</T>
            {mine.length === 0 ? <T kind="small" style={{ paddingVertical: 8 }}>None here.</T> : (
              <View style={{ gap: 10, marginTop: 8 }}>
                {mine.map((o) => (
                  <Card key={o.id} pad={14}>
                    <Press onPress={() => open(o)} label={`Open ${o.title}`} give={0.99}>
                      <T kind="strong">{o.title}</T>
                      <T kind="small">{[OKIND[o.kind], o.org].filter(Boolean).join(' · ')}</T>
                      {closing(o) ? <T kind="small" color={o.deadline! < dayKey(now) || dayDiff(now, fromDayKey(o.deadline!)) < 4 ? C.oxblood : C.soft}>{closing(o)}</T> : null}
                    </Press>
                    {n < 3 && <TextButton title={`Move to ${WON[OPPORTUNITY_STAGES[n + 1]!].toLowerCase()}`} onPress={() => void step(o)} />}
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
  const url = /^https?:\/\//i.test(link.trim()) ? link.trim() : link.trim() ? `https://${link.trim()}` : '';
  const submit = async () => {
    await save('opportunity', { id: o?.id ?? newId(), title: title.trim(), org: org.trim(), kind, stage, deadline, link: url, notes: notes.trim(), createdAt: o?.createdAt ?? Date.now() });
    if (stage === 'won' && o?.stage !== 'won') celebrate('Congratulations. You earned this one.');
    else cue('done');
    onClose();
  };
  return (
    <>
      <Field label="Role or programme" value={title} onChangeText={setTitle} maxLength={120} autoFocus={!o} />
      <Field label="Organisation" value={org} onChangeText={setOrg} maxLength={80} />
      <Choice options={OPPORTUNITY_KINDS} labels={OKIND} value={kind} onChange={setKind} />
      <View style={{ gap: 6 }}><T kind="micro">Stage</T><Choice options={OPPORTUNITY_STAGES} labels={WON} value={stage} onChange={setStage} /></View>
      <View>
        <T kind="micro">Closing date</T>
        <Row gap={20}><TextButton title={deadline ? short(deadline) : 'Choose a date'} onPress={() => setPicking(!picking)} />{deadline && <TextButton title="Clear" color={C.soft} onPress={() => setDeadline(undefined)} />}</Row>
        {picking && <DatePick value={deadline ?? dayKey(new Date())} onPick={(k) => (setDeadline(k), setPicking(false))} />}
      </View>
      <Field label="Link" value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={500} />
      {url && o?.link ? <Row><TextButton title="Open the link" onPress={() => void Linking.openURL(url).catch(() => {})} /></Row> : null}
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={3000} />
      <Button title="Save" disabled={!title.trim()} onPress={() => void submit()} />
      {o && <DeleteButton title="Delete opportunity" onDelete={() => void remove('opportunity', o.id).then(onClose)} />}
    </>
  );
}
