import { agenda, type Entry, progressOf } from '../lib/agenda';
import { addDays, dayKey, fromDayKey } from '../lib/time';
import { celebrate } from '../ui/Celebrate';
import { settings, useData } from './store';

/** Says so, once, when the last open thing of today has just been ticked. */
export function celebrateDay(e: Entry) {
  const now = new Date();
  if (e.day !== dayKey(now)) return;
  const day = fromDayKey(e.day);
  const p = progressOf(agenda(useData.getState().data, settings(), day, addDays(day, 1), now));
  if (p.total > 1 && p.done === p.total) celebrate('100% complete. Rest well.');
}
