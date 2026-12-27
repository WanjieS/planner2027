import { useMemo } from 'react';
import { agenda, type Entry } from '../lib/agenda';
import { dayKey } from '../lib/time';
import { useData, useSettings } from './store';

/** Everything dated between two days. The list is only rebuilt when a record, the day or the range changes. */
export function useAgenda(from: Date, to: Date, now: Date): Entry[] {
  const data = useData((s) => s.data);
  const s = useSettings();
  const today = dayKey(now);
  const [a, z] = [+from, +to];
  return useMemo(() => agenda(data, s, new Date(a), new Date(z), now), [data, s, a, z, today]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** What a masked line says instead: enough to plan around, nothing to read over a shoulder. */
export const shownTitle = (e: Entry, hidden: boolean) =>
  !hidden || !e.secret ? e.title : e.from === 'google' ? 'Private event' : e.from === 'bill' ? 'Payment due' : 'Payment';
