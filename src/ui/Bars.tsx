import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Row, T } from './kit';
import { C } from './theme';

export type Series = { name: string; color: string };

/**
 * Small bar chart. One scale for every series, thin bars rising from a shared baseline. Tapping a
 * column shows its exact numbers, and each column reads them aloud to a screen reader.
 */
export function Bars({ series, rows, format, height = 104, target }: { series: Series[]; rows: { label: string; long: string; values: number[] }[]; format: (n: number) => string; height?: number; target?: { value: number; label: string } }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(1, target?.value ?? 0, ...rows.flatMap((r) => r.values));
  const row = picked === null ? undefined : rows[picked];
  const barW = rows.length > 10 ? 6 : 10;
  return (
    <View>
      <Row between style={{ minHeight: 24, marginBottom: 6 }} wrap>
        {series.length > 1 ? (
          <Row gap={12}>
            {series.map((s) => (
              <Row key={s.name} gap={5}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: s.color }} /><T kind="small">{s.name}</T></Row>
            ))}
          </Row>
        ) : target ? <T kind="small">{target.label}</T> : <View />}
      </Row>
      <View style={{ height, justifyContent: 'flex-end' }}>
        {target && <View style={{ position: 'absolute', left: 0, right: 0, bottom: (target.value / max) * (height - 4), borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.soft }} />}
        <View style={{ flexDirection: 'row', height, borderBottomWidth: 1.5, borderColor: C.line }}>
          {rows.map((r, i) => (
            <Pressable key={r.long} onPress={() => setPicked(i === picked ? null : i)} accessibilityRole="button" accessibilityLabel={`${r.long}: ${r.values.map((v, k) => `${series[k]!.name} ${format(v)}`).join(', ')}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, borderRadius: 6, backgroundColor: i === picked ? C.blush : 'transparent' }}>
              {r.values.map((v, k) => (
                <View key={k} style={{ width: barW, height: v > 0 ? Math.max(3, (v / max) * (height - 4)) : 0, backgroundColor: series[k]!.color, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
              ))}
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {rows.map((r) => <T key={r.long} kind="small" center numberOfLines={1} style={{ flex: 1, fontSize: rows.length > 10 ? 10 : 11 }}>{r.label}</T>)}
      </View>
      <T kind="small" style={{ minHeight: 18, marginTop: 4 }}>
        {row ? `${row.long}: ${row.values.map((v, k) => (series.length > 1 ? `${series[k]!.name.toLowerCase()} ${format(v)}` : format(v))).join(', ')}` : 'Tap a bar for the numbers.'}
      </T>
    </View>
  );
}
