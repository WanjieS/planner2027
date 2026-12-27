import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { deleteItem, saveItem } from '../data/planner';
import { useSettings } from '../data/store';
import { type Item, type ItemType, type Pillar, type Surface, SURFACES } from '../data/types';
import { DEFAULT_SHOW, timeOf } from '../lib/agenda';
import { dayKey, fromDayKey, monthName, weekdayName } from '../lib/time';
import { cue } from '../platform/feedback';
import { DatePick } from '../ui/DatePick';
import { closeEntry, useEntrySheet } from '../ui/entryStore';
import { Icon, type IconName } from '../ui/Icon';
import { Button, Choice, DeleteButton, Field, Press, Row, T } from '../ui/kit';
import { PILLARS } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { C, F } from '../ui/theme';
import { TimePick } from '../ui/TimePick';

const TYPES: Record<ItemType, string> = { task: 'Task', block: 'Time block', event: 'Event', deadline: 'Deadline' };
const PLACES: Record<Surface, string> = { daily: 'Daily schedule', weekly: 'Weekly schedule', calendar: 'Master calendar', todo: "Today's to-do", rundown: "This week's rundown" };

/** One form for everything with a date. It is saved once and shown in every place that is ticked. */
export function QuickEntry() {
  const { draft, n } = useEntrySheet();
  return draft ? <Form key={n} draft={draft} /> : null;
}

function Form({ draft }: { draft: Partial<Item> }) {
  const s = useSettings();
  const old = draft.id ? (draft as Item) : null;
  const [title, setTitle] = useState(draft.title ?? '');
  const [type, setType] = useState<ItemType>(draft.type ?? 'task');
  const [date, setDate] = useState(draft.date ?? dayKey(new Date()));
  const [start, setStart] = useState(draft.start);
  const [end, setEnd] = useState(draft.end);
  const [notes, setNotes] = useState(draft.notes ?? '');
  const [pillars, setPillars] = useState<Pillar[]>(draft.pillars ?? []);
  const [show, setShow] = useState<Surface[]>(draft.show ?? DEFAULT_SHOW[draft.type ?? 'task']);
  const [touched, setTouched] = useState(!!draft.show);
  const [open, setOpen] = useState<'date' | 'start' | 'end' | null>(null);
  const d = fromDayKey(date);
  const near = Math.ceil((new Date().getHours() * 60 + new Date().getMinutes()) / 15) * 15;

  const pickType = (t: ItemType) => {
    setType(t);
    if (!touched) setShow(DEFAULT_SHOW[t]);
    if (t === 'block' && start === undefined) (setStart(Math.min(near, 1380)), setEnd(Math.min(near + 60, 1440)));
  };
  const flip = <V,>(list: V[], v: V) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const nowhere = show.length + pillars.length === 0;
  const submit = async () => {
    await saveItem({ ...(old ?? {}), title: title.trim(), type, date, start, end: start === undefined || (end ?? 0) <= start ? undefined : end, notes: notes.trim(), pillars, show });
    cue('done');
    closeEntry();
  };
  return (
    <Sheet open title={old ? 'Edit entry' : 'Quick entry'} onClose={closeEntry} footer={<Button title="Save" disabled={!title.trim() || nowhere} onPress={() => void submit()} />}>
      <TextInput
        accessibilityLabel="Title" value={title} onChangeText={setTitle} placeholder="What is it?" placeholderTextColor="#85796E" autoFocus={!old} maxLength={120} returnKeyType="done"
        style={{ fontFamily: F.serif, fontSize: 26, color: C.ink, paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line, outlineWidth: 0, outlineStyle: 'solid' }}
      />
      <Choice options={['task', 'block', 'event', 'deadline'] as const} labels={TYPES} value={type} onChange={pickType} />
      <View style={{ gap: 10 }}>
        <Row wrap gap={8}>
          <Pill icon="calendar" title={`${weekdayName(d).slice(0, 3)} ${d.getDate()} ${monthName(d.getMonth()).slice(0, 3)}`} label="Date" on={open === 'date'} onPress={() => setOpen(open === 'date' ? null : 'date')} />
          <Pill icon="clock" title={start === undefined ? 'Start time' : timeOf(start)} label="Start time" on={open === 'start'} onPress={() => setOpen(open === 'start' ? null : 'start')} />
          {start !== undefined && <Pill title={end === undefined ? 'End time' : `to ${timeOf(end)}`} label="End time" on={open === 'end'} onPress={() => setOpen(open === 'end' ? null : 'end')} />}
        </Row>
        {open === 'date' && <DatePick value={date} onPick={(k) => (setDate(k), setOpen(null))} />}
        {open === 'start' && <TimePick key="start" value={start} near={near} onPick={(m) => {
          // Moving the start keeps the length.
          setEnd(Math.min(1440, m + (start !== undefined && end !== undefined ? end - start : 60)));
          setStart(m);
          setOpen('end');
        }} onClear={() => (setStart(undefined), setEnd(undefined), setOpen(null))} />}
        {open === 'end' && start !== undefined && <TimePick key="end" value={end} from={start + 15} near={start + 60} onPick={(m) => (setEnd(m), setOpen(null))} onClear={() => (setEnd(undefined), setOpen(null))} />}
      </View>
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={1000} style={{ minHeight: 64 }} />
      <View style={{ gap: 6 }}>
        <T kind="micro">Show on</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 }}>
          {SURFACES.map((x) => <Box key={x} title={PLACES[x]} on={show.includes(x)} onPress={() => (setTouched(true), setShow((v) => flip(v, x)))} />)}
          {PILLARS.map((p) => <Box key={p.id} title={p.name} dot={p.color} on={pillars.includes(p.id)} onPress={() => setPillars((v) => flip(v, p.id))} />)}
        </View>
        {nowhere && <T kind="small" color={C.oxblood}>Choose at least one place, so you can find it again.</T>}
      </View>
      {s.calendar.on && s.calendar.push && type !== 'task' && type !== 'deadline' && start !== undefined && <T kind="small">This is also sent to your Google Calendar.</T>}
      {old && <DeleteButton title="Delete entry" onDelete={() => void deleteItem(old).then(closeEntry)} />}
    </Sheet>
  );
}

const Pill = ({ icon, title, label, on, onPress }: { icon?: IconName; title: string; label: string; on: boolean; onPress: () => void }) => (
  <Press onPress={onPress} label={`${label}, ${title}`} accessibilityState={{ expanded: on }} style={{ minHeight: 40, paddingHorizontal: 15, borderRadius: 20, borderWidth: 1, borderColor: on ? C.champagne : C.line, backgroundColor: C.card, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
    {icon && <Icon name={icon} size={15} color={C.soft} weight={1.5} />}
    <T kind="strong" style={{ fontSize: 13 }}>{title}</T>
  </Press>
);

const Box = ({ title, on, onPress, dot }: { title: string; on: boolean; onPress: () => void; dot?: string }) => (
  <Press onPress={onPress} label={title} accessibilityRole="checkbox" accessibilityState={{ checked: on }} hitSlop={0} give={0.99} style={{ width: '46%', flexGrow: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
    <View style={{ width: 19, height: 19, borderRadius: 6, borderWidth: 1, borderColor: on ? C.obsidian : '#B9ADA0', backgroundColor: on ? C.obsidian : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on && <Icon name="check" size={12} color={C.ivory} weight={2.4} />}</View>
    <T kind="small" color={C.ink} numberOfLines={2} style={{ flex: 1 }}>{title}</T>
    {dot && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} />}
  </Press>
);
