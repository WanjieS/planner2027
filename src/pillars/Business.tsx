import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useAll, useSettings } from '../data/store';
import type { CrmRecord } from '../data/types';
import { sumByCurrency, PROVIDER_NAME } from '../lib/tools';
import { dayDiff, shortMonth } from '../lib/time';
import { Icon } from '../ui/Icon';
import { Card, Heading, Press, Row, T, TextButton } from '../ui/kit';
import { go } from '../ui/nav';
import { C } from '../ui/theme';
import { useMoney } from '../ui/useMoney';

const thousands = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Leads, follow-ups and sales from connected tools. Names and amounts hide with privacy masking. */
export function Business({ now }: { now: Date }) {
  const { hidden } = useMoney();
  const s = useSettings();
  const list = useAll('crm');
  const any = Object.keys(s.tools).length > 0;
  if (!any) return (
    <>
      <Heading>Clients and sales</Heading>
      <Card fill={C.parchment}><T style={{ color: C.soft }}>Connect HubSpot, Pipedrive, monday.com, Shopify or Notion to see leads, follow-ups and sales here.</T><TextButton title="Open connections" onPress={() => go('settings')} /></Card>
    </>
  );
  const of = (k: CrmRecord['kind']) => list.filter((r) => r.kind === k);
  const total = (rows: CrmRecord[]) => (hidden ? '•••' : sumByCurrency(rows).slice(0, 2).map((t) => `${t.currency} ${thousands(t.amount)}`).join(' + ') || '0');
  const [leads, follow, sales, docs] = [of('lead'), of('followup').sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity)), of('revenue'), of('doc').sort((a, b) => (b.at ?? 0) - (a.at ?? 0))];
  return (
    <>
      <Heading action="Connections" onAction={() => go('settings')}>Clients and sales</Heading>
      <Card pad={0}>
        <Row gap={0} style={{ alignItems: 'stretch' }}>
          <View style={{ flex: 1, padding: 16 }}><T kind="micro">Sales this month</T><T kind="title" adjustsFontSizeToFit numberOfLines={2} style={{ marginTop: 4 }}>{total(sales)}</T><T kind="small">{sales.length} {sales.length === 1 ? 'sale' : 'sales'}</T></View>
          <View style={{ flex: 1, padding: 16, borderLeftWidth: 1, borderColor: C.line }}><T kind="micro">Open leads</T><T kind="title" adjustsFontSizeToFit numberOfLines={2} style={{ marginTop: 4 }}>{total(leads)}</T><T kind="small">{leads.length} active</T></View>
        </Row>
      </Card>
      <List title="Leads" rows={[...leads].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))} now={now} />
      <List title="Follow-ups" rows={follow} now={now} due />
      <List title="Recent documents" rows={docs} now={now} />
    </>
  );
}

function List({ title, rows, now, due }: { title: string; rows: CrmRecord[]; now: Date; due?: boolean }) {
  const { hidden } = useMoney();
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <View style={{ marginTop: 18 }}>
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
            {r.amount !== undefined ? <T kind="strong">{hidden ? '•••' : `${r.currency ?? 'KES'} ${thousands(r.amount)}`}</T> : r.url ? <Icon name="external-link" size={16} color={C.soft} weight={1.5} /> : null}
          </Press>
        );
      })}
      {rows.length > 4 && !all && <TextButton title={`Show all ${rows.length}`} onPress={() => setAll(true)} />}
    </View>
  );
}
