import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useAll, useSettings } from '../data/store';
import type { CrmRecord } from '../data/types';
import { PROVIDER_NAME } from '../lib/tools';
import { dayDiff, shortMonth } from '../lib/time';
import { Icon } from '../ui/Icon';
import { Card, Heading, Press, T, TextButton } from '../ui/kit';
import { go } from '../ui/nav';
import { C } from '../ui/theme';
import { useMoney } from '../ui/useMoney';

/** Follow-ups from starred mail, and the documents last worked on. Names hide with privacy masking. */
export function Business({ now }: { now: Date }) {
  const s = useSettings();
  const list = useAll('crm');
  if (!Object.keys(s.tools).length) return (
    <>
      <Heading>Follow-ups and documents</Heading>
      <Card fill={C.parchment}><T style={{ color: C.soft }}>Connect Gmail, Google Drive or Notion to see starred mail and recent documents here.</T><TextButton title="Open connections" onPress={() => go('settings')} /></Card>
    </>
  );
  return (
    <>
      <Heading action="Connections" onAction={() => go('settings')}>Follow-ups and documents</Heading>
      {list.length === 0 && <T kind="small">Nothing to follow up. Star a mail in Gmail and it appears here.</T>}
      <List title="Follow-ups" rows={list.filter((r) => r.kind === 'followup').sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity))} now={now} due />
      <List title="Recent documents" rows={list.filter((r) => r.kind === 'doc').sort((a, b) => (b.at ?? 0) - (a.at ?? 0))} now={now} />
    </>
  );
}

function List({ title, rows, now, due }: { title: string; rows: CrmRecord[]; now: Date; due?: boolean }) {
  const { hidden } = useMoney();
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <View style={{ marginBottom: 18 }}>
      <T kind="micro" style={{ marginBottom: 2 }}>{title}</T>
      {rows.slice(0, all ? 50 : 4).map((r, i) => {
        const d = r.at ? new Date(r.at) : null;
        const late = due && d && r.provider !== 'gmail' ? dayDiff(d, now) : 0;
        const name = hidden ? 'Hidden' : r.title;
        return (
          <Press key={r.id} quiet={!r.url} onPress={() => r.url && void Linking.openURL(r.url).catch(() => {})} label={`${name}, ${PROVIDER_NAME[r.provider]}`} give={0.99} style={{ opacity: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
            <View style={{ flex: 1 }}>
              <T kind="strong" numberOfLines={2}>{name}</T>
              <T kind="small" numberOfLines={1} color={late > 0 ? C.oxblood : C.soft}>{[PROVIDER_NAME[r.provider], hidden ? '' : r.stage, late > 0 ? `${late} ${late === 1 ? 'day' : 'days'} late` : d ? `${d.getDate()} ${shortMonth(d.getMonth())}` : ''].filter(Boolean).join(' · ')}</T>
            </View>
            {r.url ? <Icon name="external-link" size={16} color={C.soft} weight={1.5} /> : null}
          </Press>
        );
      })}
      {rows.length > 4 && !all && <TextButton title={`Show all ${rows.length}`} onPress={() => setAll(true)} />}
    </View>
  );
}
