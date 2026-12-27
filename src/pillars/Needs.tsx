import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { warnIfOver } from '../data/actions';
import { all, remove, save, settings, useAll } from '../data/store';
import type { Want } from '../data/types';
import { limitStates, parseAmount } from '../lib/finance';
import { newId } from '../lib/id';
import { COOL_DAYS, coolFrom, cooling, coolingLeft, totalOf } from '../lib/wants';
import { cue } from '../platform/feedback';
import { Button, Card, Check, DeleteButton, Field, Press, Row, Struck, T, TextButton, Toggle } from '../ui/kit';
import { go } from '../ui/nav';
import { Sheet } from '../ui/Sheet';
import { C, F } from '../ui/theme';
import { useMoney } from '../ui/useMoney';

const KINDS = ['need', 'want'] as const;

/** Two columns, so a want has to sit next to the needs it competes with. */
export function NeedsAndWants({ now, brief }: { now: Date; brief?: boolean }) {
  const list = useAll('want').sort((a, b) => Number(!!a.boughtAt) - Number(!!b.boughtAt) || b.createdAt - a.createdAt);
  const [openId, setOpen] = useState<string | null>(null);
  const open = list.find((w) => w.id === openId);
  const money = useMoney();
  return (
    <View style={{ marginTop: 34 }}>
      <Row between style={{ marginBottom: 8 }}><T kind="title" accessibilityRole="header">Needs and wants</T>{brief && <TextButton title="Open Financial" onPress={() => go('money')} />}</Row>
      <Card pad={0} style={{ flexDirection: 'row' }}>
        {KINDS.map((kind) => {
          const mine = list.filter((w) => w.kind === kind);
          return (
            <View key={kind} style={{ flex: 1, padding: 14, borderLeftWidth: kind === 'want' ? 1 : 0, borderColor: C.line }}>
              <T kind="micro">{kind === 'need' ? 'Needs' : 'Wants'}</T>
              <T kind="title" style={{ marginTop: 2, marginBottom: 6 }} adjustsFontSizeToFit numberOfLines={1}>{money.fmt(totalOf(mine))}</T>
              {mine.slice(0, brief ? 4 : 30).map((w) => <Line key={w.id} w={w} now={+now} onOpen={() => setOpen(w.id)} />)}
              {brief && mine.length > 4 && <T kind="small">and {mine.length - 4} more</T>}
              <Add kind={kind} />
            </View>
          );
        })}
      </Card>
      <Sheet open={!!open} title={open?.title ?? ''} onClose={() => setOpen(null)}>{open && <Detail key={open.id} w={open} now={now} onClose={() => setOpen(null)} />}</Sheet>
    </View>
  );
}

function Line({ w, now, onOpen }: { w: Want; now: number; onOpen: () => void }) {
  const money = useMoney();
  return (
    <Press onPress={onOpen} label={`${w.title}, ${w.boughtAt ? 'bought' : money.fmt(w.cost)}. Open`} give={0.99} hitSlop={0} style={{ flexDirection: 'row', gap: 9, minHeight: 48, paddingVertical: 7 }}>
      <View style={{ paddingTop: 2 }}><Check on={!!w.boughtAt} size={17} /></View>
      <View style={{ flex: 1 }}>
        <Struck done={!!w.boughtAt} lines={2} style={{ fontSize: 13, lineHeight: 18 }}>{w.title}</Struck>
        <T kind="small" style={{ fontSize: 12, lineHeight: 16 }} color={cooling(w, now) && !w.boughtAt ? C.oxblood : C.soft}>{w.boughtAt ? 'Bought' : cooling(w, now) ? `Cooling off, ${coolingLeft(w, now)}` : w.cost ? money.fmt(w.cost) : 'No price yet'}</T>
      </View>
    </Press>
  );
}

function Add({ kind }: { kind: Want['kind'] }) {
  const [text, setText] = useState<string | null>(null);
  const add = () => {
    const t = (text ?? '').trim();
    setText(null);
    if (!t) return;
    // "Boots 4500" or "Boots 4.5k" fills in the price as well.
    const m = /^(.*\S)\s+(?:kes|ksh)?\s*(\d[\d,.]*\s*[km]?)$/i.exec(t);
    const cost = m ? parseAmount(m[2]!) : null;
    const now = Date.now();
    void save('want', { id: newId(), kind, title: (m && cost ? m[1]! : t).slice(0, 80), cost: cost ?? 0, createdAt: now, coolUntil: kind === 'want' ? coolFrom(now) : undefined });
    cue('done');
  };
  if (text === null) return <TextButton title={`+ Add a ${kind}`} onPress={() => setText('')} />;
  return <TextInput accessibilityLabel={`Add a ${kind}`} autoFocus value={text} onChangeText={setText} onSubmitEditing={add} onBlur={add} placeholder={kind === 'need' ? 'Textbook 1200' : 'Boots 4500'} placeholderTextColor="#85796E" maxLength={100} returnKeyType="done" style={{ fontFamily: F.body, fontSize: 13, color: C.ink, minHeight: 42, borderBottomWidth: 1, borderColor: C.champagne, outlineWidth: 0, outlineStyle: 'solid', width: '100%' }} />;
}

function Detail({ w, now, onClose }: { w: Want; now: Date; onClose: () => void }) {
  const [title, setTitle] = useState(w.title);
  const [cost, setCost] = useState(w.cost ? String(w.cost) : '');
  const n = cost.trim() ? parseAmount(cost) : 0;
  const wait = cooling(w, +now);
  const edited = () => ({ ...w, title: title.trim() || w.title, cost: n ?? w.cost });
  const buy = async (log: boolean) => {
    const e = edited();
    let txId: string | undefined;
    if (log) {
      const before = limitStates(all('tx'), settings(), new Date());
      txId = newId();
      await save('tx', { id: txId, direction: 'out', amount: e.cost, fee: 0, party: e.title, category: 'shopping', scope: 'personal', essential: e.kind === 'need', at: Date.now(), source: 'manual' });
      await warnIfOver(before);
    }
    await save('want', { ...e, boughtAt: Date.now(), txId });
    cue('done');
    onClose();
  };
  if (w.boughtAt) {
    const undo = async () => {
      if (w.txId) await remove('tx', w.txId);
      await save('want', { ...w, boughtAt: undefined, txId: undefined });
      onClose();
    };
    return <><T>You bought this{w.txId ? ' and it is in your ledger' : ''}.</T><Button tone="light" title={w.txId ? 'Undo, and take it out of the ledger' : 'Undo'} onPress={() => void undo()} /><DeleteButton title="Remove from the list" ask="Remove it? The ledger entry stays." onDelete={() => void remove('want', w.id).then(onClose)} /></>;
  }
  return (
    <>
      <Field label="Name" value={title} onChangeText={setTitle} maxLength={80} />
      <Field label="Estimated cost in KES" value={cost} onChangeText={setCost} keyboardType="numbers-and-punctuation" placeholder="4,500 or 4.5k" />
      {w.kind === 'want' && (
        <Toggle title="Cooling off" note={wait ? `${coolingLeft(w, +now)} before it can become an expense.` : `Waits ${COOL_DAYS} days, so you only buy what you still want.`} value={wait} onChange={(on) => void save('want', { ...edited(), coolUntil: on ? coolFrom(Date.now()) : undefined })} />
      )}
      <Row wrap gap={22}><TextButton title={w.kind === 'want' ? 'This is really a need' : 'This is really a want'} onPress={() => void save('want', { ...edited(), kind: w.kind === 'want' ? 'need' : 'want', coolUntil: w.kind === 'want' ? undefined : coolFrom(Date.now()) })} /></Row>
      <Button tone="light" title="Save changes" disabled={n === null} onPress={() => void save('want', edited()).then(onClose)} />
      <Button title="Bought it, add to ledger" disabled={wait || !n} onPress={() => void buy(true)} />
      <Row><TextButton title="Bought it, already in my ledger" disabled={wait} onPress={() => void buy(false)} /></Row>
      {wait && <T kind="small">Still cooling off. Come back when the time is up, or turn cooling off above.</T>}
      <DeleteButton title="Let it go" ask="Take it off the list?" onDelete={() => void remove('want', w.id).then(onClose)} />
    </>
  );
}
