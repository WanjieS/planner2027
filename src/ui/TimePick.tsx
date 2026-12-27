import { ScrollView, View } from 'react-native';
import { timeOf } from '../lib/agenda';
import { Chip, Row, TextButton } from './kit';

const STEP = 15;
const WIDE = 98;

/** A strip of quarter hours, already scrolled to the one that matters. */
export function TimePick({ value, from = 0, near, onPick, onClear }: { value?: number; from?: number; near: number; onPick: (m: number) => void; onClear: () => void }) {
  const times = Array.from({ length: Math.floor((1440 - from) / STEP) }, (_, i) => from + i * STEP);
  const at = Math.max(0, times.findIndex((t) => t >= (value ?? near)));
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentOffset={{ x: Math.max(0, at * WIDE - 60), y: 0 }} style={{ marginHorizontal: -22 }} contentContainerStyle={{ paddingHorizontal: 22 }}>
        <Row gap={0}>{times.map((t) => <View key={t} style={{ width: WIDE, paddingRight: 8 }}><Chip title={timeOf(t)} on={t === value} onPress={() => onPick(t)} /></View>)}</Row>
      </ScrollView>
      <Row><TextButton title="No time" onPress={onClear} /></Row>
    </View>
  );
}
