import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { seenSlack, syncSlack } from '../data/connections';
import { useAll, useSettings } from '../data/store';
import type { SlackMessage } from '../data/types';
import { clock, dayKey, inPeriod, shortMonth } from '../lib/time';
import { openConnection } from '../ui/connectStore';
import { Planned } from '../ui/Entries';
import { openEntry } from '../ui/entryStore';
import { Button, Card, Choice, Empty, Heading, Hero, Row, T, Tag, TextButton } from '../ui/kit';
import { Split } from '../ui/layout';
import { type PageProps, toTimeframe } from '../ui/nav';
import { C } from '../ui/theme';
import { useMoney } from '../ui/useMoney';

const isNew = (m: SlackMessage, seenAt: number) => !m.mine && m.at > seenAt;

/** The club's Slack channels, read only, beside what is planned for it. */
export function BecauseSheCan(p: PageProps) {
  const s = useSettings().slack;
  const list = useAll('slack').sort((a, b) => b.at - a.at);
  // What was unread when the page opened stays marked until it is opened again.
  const [since] = useState(s.seenAt);
  const connected = s.on;
  useEffect(() => void seenSlack().catch(() => {}), [connected]);
  const unread = list.filter((m) => isNew(m, since));
  const named = unread.filter((m) => m.mention).length;
  return (
    <View>
      <Hero label="New in Slack" value={s.on ? String(unread.length) : '–'} note={!s.on ? 'Slack is not connected yet' : named ? `${named} ${named === 1 ? 'mentions' : 'mention'} you or everyone` : s.team ? `From ${s.team}` : undefined} />
      <Split
        a={<Messages {...p} list={list} since={since} />}
        b={<Planned pillar="bsc" {...p} />}
        weight={1.4}
      />
    </View>
  );
}

function Messages({ period, list, since }: PageProps & { list: SlackMessage[]; since: number }) {
  const s = useSettings().slack;
  const [channel, setChannel] = useState('all');
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(15);
  if (!s.on) return (
    <>
      <Heading>From Slack</Heading>
      <Card fill={C.parchment} style={{ gap: 12 }}>
        <T>Connect your Slack to read the Because She Can channels here. The planner can only read. It never posts, and it does not ask for your direct messages.</T>
        <Button title="Connect Slack" onPress={() => openConnection('slack')} />
      </Card>
    </>
  );
  if (!s.channels.length) return <><Heading>From Slack</Heading><Card fill={C.parchment}><T style={{ color: C.soft }}>Slack is connected. Choose the channels you want to see here.</T><TextButton title="Choose channels" onPress={() => openConnection('slack')} /></Card></>;
  const mine = list.filter((m) => channel === 'all' || m.channel === channel);
  const here = mine.filter((m) => inPeriod(period, m.at));
  const sync = async () => {
    setBusy(true);
    await syncSlack().catch(() => {});
    setBusy(false);
  };
  return (
    <>
      <Heading action={busy ? 'Reading...' : 'Refresh'} onAction={() => !busy && void sync()}>From Slack</Heading>
      {s.problem && <T kind="small" color={C.oxblood} style={{ marginBottom: 10 }}>{s.problem}</T>}
      {s.channels.length > 1 && <View style={{ marginBottom: 14 }}>
        <Choice options={['all', ...s.channels.map((c) => c.id)]} labels={Object.fromEntries([['all', 'All'], ...s.channels.map((c) => [c.id, `#${c.name}`])])} value={channel} onChange={setChannel} />
      </View>}
      {here.length === 0 ? (
        <View style={{ gap: 4 }}>
          <Empty title="Nothing posted in this time" body={mine.length ? `The latest message was on ${dateOf(mine[0]!.at)}.` : 'New messages appear when the planner opens.'} />
          {mine.length > 0 && period.tf !== 'monthly' && <TextButton title="Show the whole month" onPress={() => toTimeframe('monthly')} />}
        </View>
      ) : <View style={{ gap: 10 }}>{here.slice(0, count).map((m) => <Message key={m.id} m={m} fresh={isNew(m, since)} />)}</View>}
      {here.length > count && <TextButton title={`Show more of ${here.length}`} onPress={() => setCount((n) => n + 20)} />}
    </>
  );
}

const dateOf = (at: number) => `${new Date(at).getDate()} ${shortMonth(new Date(at).getMonth())}`;

function Message({ m, fresh }: { m: SlackMessage; fresh: boolean }) {
  const { hidden } = useMoney();
  const [whole, setWhole] = useState(false);
  const plan = () => openEntry({ title: m.text.split('\n')[0]!.slice(0, 120), notes: `${m.author} in #${m.channelName}\n${m.url}`, type: 'task', date: dayKey(new Date()), pillars: ['bsc'] });
  const long = m.text.length > 260 || m.text.split('\n').length > 5;
  return (
    <Card pad={16} style={{ borderColor: fresh ? C.champagne : C.line, paddingBottom: 6 }}>
      <Row between gap={10}>
        <T kind="strong" numberOfLines={1} style={{ flex: 1 }}>{hidden ? 'Hidden' : m.author}</T>
        {m.mention ? <Tag title="Mentions you" dot={C.oxblood} /> : fresh ? <Tag title="New" dot={C.champagne} /> : null}
      </Row>
      <T kind="small">#{m.channelName} · {dateOf(m.at)}, {clock(m.at)}</T>
      <T numberOfLines={whole ? undefined : 6} style={{ marginTop: 8 }} selectable={whole}>{hidden ? 'This message is covered by privacy masking.' : m.text}</T>
      <Row wrap gap={20} style={{ marginTop: 2 }}>
        {!hidden && <TextButton title="Add to planner" onPress={plan} />}
        <TextButton title={m.replies ? `${m.replies} ${m.replies === 1 ? 'reply' : 'replies'} in Slack` : 'Open in Slack'} onPress={() => void Linking.openURL(m.url).catch(() => {})} />
        {long && !hidden && <TextButton title={whole ? 'Show less' : 'Read all'} color={C.soft} onPress={() => setWhole(!whole)} />}
      </Row>
    </Card>
  );
}

export function useBscGlance(): string {
  const s = useSettings().slack;
  const n = useAll('slack').filter((m) => isNew(m, s.seenAt)).length;
  return !s.on ? 'Connect your Slack' : n ? `${n} new in Slack` : 'All read in Slack';
}
