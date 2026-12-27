import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Image, Platform, TextInput, useWindowDimensions, View } from 'react-native';
import { save, saveSettings, useAll, useSettings } from '../data/store';
import { useAgenda } from '../data/useAgenda';
import { affirmations } from '../lib/affirm';
import { type Progress, progressOf } from '../lib/agenda';
import { newId } from '../lib/id';
import { addDays, dayDiff, monthName, periodOf, startOfDay, weekdayName } from '../lib/time';
import { cue } from '../platform/feedback';
import { Headline, IconButton, Masthead, Press, Row, T, TextButton, Toggle } from '../ui/kit';
import { Split, useLayout } from '../ui/layout';
import { type FolderId, FOLDERS, folder, go } from '../ui/nav';
import { FOLDER_RATIO, PRINT } from '../ui/prints';
import { Ring } from '../ui/Ring';
import { Sheet } from '../ui/Sheet';
import { C, F, GUTTER } from '../ui/theme';
import { useLearnGlance } from './Academics';
import { useBscGlance } from './BecauseSheCan';
import { useCareerGlance } from './Career';
import { useCeoGlance } from './Ceo';
import { CoachCard } from './Coach';
import { OpportunityCard } from './Opportunities';
import { useMoneyGlance } from './Money';
import { NeedsAndWants } from './Needs';
import { useSocialGlance } from './Social';
import { useWellGlance } from './Wellness';

export function Home({ now }: { now: Date }) {
  const s = useSettings();
  const today = startOfDay(now);
  const week = periodOf('weekly', now);
  const entries = useAgenda(week.start, week.end, now);
  const [day, all] = useMemo(() => {
    const k = periodOf('daily', now).key;
    return [progressOf(entries.filter((e) => e.day === k)), progressOf(entries)];
  }, [entries, now]);
  const todo = useAgenda(today, addDays(today, 1), now).filter((e) => e.on.includes('todo') && e.tick && !e.done).length;
  const active = useAll('opportunity').filter((o) => o.stage !== 'won').length;
  const { tablet, page } = useLayout();
  return (
    <View>
      <View style={{ paddingTop: 26 }}>
        <T kind="micro">Home Hub</T>
        <Masthead lead="Welcome" script={s.name || undefined} size={tablet ? 76 : 52} room={page - GUTTER * 2} />
        <T kind="micro">{weekdayName(now)}, {now.getDate()} {monthName(now.getMonth())} {now.getFullYear()}</T>
      </View>

      <View style={{ flexDirection: 'row', marginTop: 20, backgroundColor: C.wine, borderRadius: 28, paddingVertical: 16, paddingHorizontal: 6 }}>
        <Kpi value={`${day.pct}%`} label="of today done" />
        <Kpi value={`${all.pct}%`} label="of this week done" />
        <Kpi value={String(todo)} label="open quick tasks" onPress={() => go('today')} />
        <Kpi value={String(active)} label="active opportunities" onPress={() => go('opps')} last />
      </View>

      <Folders now={now} />
      <Split
        a={<><Affirmation now={now} /><Rings day={day} week={all} /><CoachCard day={day} week={all} now={now} /></>}
        b={<><NeedsAndWants now={now} brief /><OpportunityCard /></>}
      />
      {Platform.OS === 'web' && <T kind="small" center style={{ marginTop: 28 }}>This browser preview uses sample data and saves nothing.</T>}
    </View>
  );
}

function Kpi({ value, label, onPress, last }: { value: string; label: string; onPress?: () => void; last?: boolean }) {
  const narrow = useWindowDimensions().width < 350;
  const body = <><T kind="display" center color={C.ivory} maxFontSizeMultiplier={1.15} style={{ fontSize: 34, lineHeight: 37 }}>{value}</T><T kind="small" center color={C.tan} maxFontSizeMultiplier={1.15} style={{ fontSize: narrow ? 10 : 11, lineHeight: 14, letterSpacing: narrow ? -0.4 : -0.1 }}>{label}</T></>;
  const box = { flex: 1, paddingHorizontal: 2, borderRightWidth: last ? 0 : 1, borderColor: 'rgba(246,235,217,0.22)' } as const;
  return onPress ? <Press onPress={onPress} label={`${value} ${label}. Open`} style={box}>{body}</Press> : <View accessible accessibilityLabel={`${value} ${label}`} style={box}>{body}</View>;
}

/* ---------- folders ---------- */

function useFolders() {
  const { folders } = useSettings();
  const known = FOLDERS.map((f) => f.id as string);
  // A folder added in a later version joins the end of an older saved order.
  const order = [...folders.order.filter((x) => known.includes(x)), ...known.filter((x) => !folders.order.includes(x))] as FolderId[];
  return { order, shown: order.filter((x) => !folders.hidden.includes(x)), folders };
}

function Folders({ now }: { now: Date }) {
  const { shown, folders } = useFolders();
  const [arranging, setArranging] = useState(false);
  const p = { period: periodOf('daily', now), now };
  const [money, ceo, career, learn, social, well] = [useMoneyGlance(p), useCeoGlance(), useCareerGlance(p), useLearnGlance(p), useSocialGlance(p), useWellGlance(p)];
  const bsc = useBscGlance();
  const today = periodOf('daily', now).key;
  const apply = useAll('opportunity').filter((o) => o.stage === 'saved');
  const due = apply.filter((o) => o.deadline === today).length;
  const line: Record<FolderId, string> = {
    today: 'Schedule and to-dos', money: `${money.big} ${money.small.split(',')[0]} today`, ceo: `${ceo.big} ${ceo.small}`, career: `${career.big} ${career.small}`, academics: `${learn.big} ${learn.small}`,
    social: `${social.big} ${social.small}`, wellness: `${well.big} ${well.small}`, bsc, opps: due ? `${due} to apply to today` : `${apply.length} saved to apply to`,
  };
  return (
    <View style={{ marginTop: 22 }}>
      <Row between><T kind="head" accessibilityRole="header">Your folders</T><TextButton title="Arrange" onPress={() => setArranging(true)} /></Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8, marginTop: 6, rowGap: folders.small ? 18 : 24 }}>
        {shown.map((id) => <Folder key={id} id={id} line={line[id]} small={folders.small} />)}
      </View>
      <Sheet open={arranging} title="Arrange folders" onClose={() => setArranging(false)}><Arrange /></Sheet>
    </View>
  );
}

function Folder({ id, line, small }: { id: FolderId; line: string; small: boolean }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const { tablet, broad } = useLayout();
  const across = (broad ? 5 : tablet ? 3 : 2) + (small ? 1 : 0);
  const open = () => box.current ? box.current.measureInWindow((x, y, w, h) => go(id, w ? { x, y, w, h } : null)) : go(id);
  return (
    <Press onPress={open} label={`${folder(id).name}. ${line}. Open folder`} hitSlop={0} give={0.965} style={{ width: `${100 / across}%`, paddingHorizontal: 6, alignItems: 'center' }}>
      <View ref={box} collapsable={false} style={{ width: '100%', aspectRatio: FOLDER_RATIO }}><Image source={PRINT[id].folder} accessibilityIgnoresInvertColors style={{ width: '100%', height: '100%' }} resizeMode="contain" /></View>
      <T kind="title" center numberOfLines={2} style={{ marginTop: small ? 0 : 2, fontSize: small ? 15 : 19, lineHeight: small ? 17 : 22 }}>{folder(id).name}</T>
      {!small && <T kind="micro" center numberOfLines={2} style={{ textTransform: 'none', letterSpacing: -0.2, fontSize: 11.5 }}>{line}</T>}
    </Press>
  );
}

function Arrange() {
  const { order, folders } = useFolders();
  const set = (patch: Partial<typeof folders>) => void saveSettings({ folders: { ...folders, order, ...patch } });
  const move = (i: number, by: number) => {
    const next = [...order];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    set({ order: next });
  };
  return (
    <>
      <Toggle title="Smaller folders" note="One more in each row." value={folders.small} onChange={(small) => set({ small })} />
      <View>
        {order.map((id, i) => {
          const off = folders.hidden.includes(id);
          return (
            <Row key={id} gap={0} style={{ minHeight: 58, borderTopWidth: 1, borderColor: C.line }}>
              <Image source={PRINT[id].folder} style={{ width: 46, height: 38, opacity: off ? 0.35 : 1 }} resizeMode="contain" />
              <T kind="strong" numberOfLines={2} color={off ? C.stone : C.ink} style={{ flex: 1, marginLeft: 10 }}>{folder(id).name}</T>
              {i > 0 && <IconButton name="arrow-up" label={`Move ${folder(id).name} up`} size={17} onPress={() => move(i, -1)} />}
              {i < order.length - 1 ? <IconButton name="arrow-down" label={`Move ${folder(id).name} down`} size={17} onPress={() => move(i, 1)} /> : <View style={{ width: 44 }} />}
              <IconButton name={off ? 'eye-off' : 'eye'} label={off ? `Show ${folder(id).name}` : `Hide ${folder(id).name}`} size={17} onPress={() => set({ hidden: off ? folders.hidden.filter((x) => x !== id) : [...folders.hidden, id] })} />
            </Row>
          );
        })}
      </View>
    </>
  );
}

/* ---------- affirmation ---------- */

function Affirmation({ now }: { now: Date }) {
  const { tablet } = useLayout();
  const lines = affirmations(useAll('affirmation'));
  const [extra, setExtra] = useState(0);
  const [edit, setEdit] = useState<{ id: string | null; text: string } | null>(null);
  // A new one each day, and as many more as you like.
  const line = lines[(Math.abs(dayDiff(new Date(2026, 0, 1), now)) + extra) % lines.length]!;
  const keep = async () => {
    if (!edit) return;
    const text = edit.text.trim();
    setEdit(null);
    if (!text) return;
    const isNew = edit.id === null;
    await save('affirmation', { id: edit.id ?? newId(), text, createdAt: Date.now() });
    cue('done');
    // The newest of your own is first in the list, so bring that one round.
    if (isNew) setExtra(lines.length + 1 - (Math.abs(dayDiff(new Date(2026, 0, 1), now)) % (lines.length + 1)));
  };
  const drop = async (id: string) => {
    setEdit(null);
    await save('affirmation', { id, text: '', createdAt: Date.now(), hidden: true });
  };
  return (
    <View style={{ marginTop: 34, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: C.ink, paddingTop: 14, paddingBottom: 6 }}>
      <T kind="micro" color={C.red}>Daily affirmation</T>
      {edit ? (
        <TextInput
          accessibilityLabel="Affirmation" autoFocus multiline value={edit.text} onChangeText={(text) => setEdit({ ...edit, text })} maxLength={160} placeholder="Write your own" placeholderTextColor="#7A6554"
          style={{ alignSelf: 'stretch', fontFamily: F.head, fontSize: 34, lineHeight: 36, color: C.ink, marginTop: 12, minHeight: 60, borderBottomWidth: 1, borderColor: C.red, paddingVertical: 6, outlineWidth: 0, outlineStyle: 'solid' }}
        />
      ) : (
        <Press onPress={() => setEdit({ id: line.id, text: line.text })} label={`${line.text} Edit`} give={0.99} style={{ marginTop: 12, minHeight: 60, justifyContent: 'center' }}><Headline size={tablet ? 46 : 38}>{line.text}</Headline></Press>
      )}
      <Row gap={24} style={{ marginTop: 8 }}>
        {edit ? <><TextButton title="Save" onPress={() => void keep()} /><TextButton title="Cancel" color={C.soft} onPress={() => setEdit(null)} />{edit.id && lines.length > 1 && <TextButton title="Remove" color={C.soft} onPress={() => void drop(edit.id!)} />}</>
          : <><TextButton title="Another" onPress={() => setExtra((x) => x + 1)} /><TextButton title="Add your own" onPress={() => setEdit({ id: null, text: '' })} /></>}
      </Row>
    </View>
  );
}

const words = (p: Progress) => (p.total ? `${p.done} of ${p.total} done` : 'Nothing planned');
const Rings = ({ day, week }: { day: Progress; week: Progress }) => (
  <Row gap={0} style={{ marginTop: 34, justifyContent: 'space-evenly' }}>
    <Ring pct={day.pct} label="Today" note={words(day)} />
    <Ring pct={week.pct} label="This week" note={words(week)} />
  </Row>
);
