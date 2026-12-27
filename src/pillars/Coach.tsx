import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { save, useAll } from '../data/store';
import { overdueItems, type Progress } from '../lib/agenda';
import { coach } from '../lib/coach';
import { dayKey } from '../lib/time';
import { coachReply, getAiKey } from '../platform/ai';
import { cue } from '../platform/feedback';
import { Icon } from '../ui/Icon';
import { Button, Card, Field, Press, Row, T, TextButton, useEaseTo } from '../ui/kit';
import { C } from '../ui/theme';

/** A short check-in that answers to the ring. It works offline; Claude replies only when asked. */
export function CoachCard({ day, week, now }: { day: Progress; week: Progress; now: Date }) {
  const today = dayKey(now);
  const saved = useAll('checkin');
  const mine = saved.find((c) => c.id === today);
  const late = overdueItems(useAll('item'), now).length;
  const view = coach(day, week, late, now);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const turn = useEaseTo(open ? 1 : 0);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 90}deg` }] }));
  useEffect(() => {
    if (open) void getAiKey().then((k) => setAi(!!k));
  }, [open]);
  const question = mine?.question ?? view.question;
  const keep = async () => {
    const answer = (text ?? '').trim();
    if (!answer) return;
    await save('checkin', { id: today, question, answer, at: Date.now() });
    setText(null);
    cue('done');
  };
  const ask = async () => {
    if (!mine) return;
    setBusy(true);
    setProblem(null);
    try {
      const reply = await coachReply({ question: mine.question, answer: mine.answer, done: day.done, total: day.total, weekPercent: week.pct, hour: now.getHours() });
      await save('checkin', { ...mine, reply });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Try again in a moment.');
    }
    setBusy(false);
  };
  const last = saved.filter((c) => c.id < today).sort((a, b) => b.id.localeCompare(a.id))[0];
  return (
    <Card pad={0} style={{ marginTop: 34, overflow: 'hidden' }}>
      <Press onPress={() => setOpen(!open)} label={`Life coach. ${view.title}. ${view.line}`} accessibilityState={{ expanded: open }} give={0.995} style={{ backgroundColor: C.wine, padding: 20 }}>
        <Row between><T kind="micro" color={C.tan}>Life coach</T><Animated.View style={chevron}><Icon name="chevron-right" size={18} color={C.ivory} weight={1.5} /></Animated.View></Row>
        <T kind="title" color={C.ivory} style={{ marginTop: 8 }}>{view.title}</T>
        <T color={C.tan} style={{ marginTop: 4 }}>{view.line}</T>
      </Press>
      {open && (
        <View style={{ padding: 20, gap: 14 }}>
          <T kind="quote">{question}</T>
          {mine && text === null ? (
            <>
              <T>{mine.answer}</T>
              {mine.reply && <View style={{ borderLeftWidth: 1.5, borderColor: C.red, paddingLeft: 14 }}><T kind="micro">Claude</T><T style={{ marginTop: 4 }}>{mine.reply}</T></View>}
              <Row wrap gap={22}><TextButton title="Change my answer" onPress={() => setText(mine.answer)} />{ai && <TextButton title={busy ? 'Claude is thinking...' : mine.reply ? 'Ask again' : 'Ask Claude to reply'} disabled={busy} onPress={() => void ask()} />}</Row>
              {ai ? <T kind="small">Claude sees this answer and how many things you finished, never their names.</T> : <T kind="small">Add a Claude key in Settings to get a written reply.</T>}
            </>
          ) : (
            <>
              <Field label="Today's check-in" value={text ?? ''} onChangeText={setText} multiline maxLength={600} style={{ minHeight: 76 }} />
              <Button small title="Keep it" onPress={() => void keep()} disabled={!(text ?? '').trim()} />
            </>
          )}
          {problem && <T kind="strong" color={C.red}>{problem}</T>}
          {last && <View style={{ gap: 2 }}><T kind="micro">Last time</T><T kind="small">{last.answer}</T></View>}
        </View>
      )}
    </Card>
  );
}
