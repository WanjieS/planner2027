import type { Entry } from '../lib/agenda';
import { newId } from '../lib/id';
import { refreshReminders } from './actions';
import { syncGoogleCalendar } from './connections';
import { remove, save, saveSettings, settings, useData } from './store';
import type { Item, Opportunity } from './types';

let soon: ReturnType<typeof setTimeout> | undefined;
/** Sends changes to Google a moment after the last edit, so a burst of taps is one sync. */
function pushSoon() {
  const c = settings().calendar;
  if (!c.on || !c.push) return;
  clearTimeout(soon);
  soon = setTimeout(() => void syncGoogleCalendar().catch(() => {}), 2500);
}

export async function saveItem(i: Omit<Item, 'id' | 'createdAt' | 'updatedAt'> & Partial<Item>) {
  const now = Date.now();
  await save('item', { ...i, id: i.id ?? newId(), createdAt: i.createdAt ?? now, updatedAt: now });
  pushSoon();
}

export async function deleteItem(i: Item) {
  await remove('item', i.id);
  if (i.google && !i.google.off) {
    const c = settings().calendar;
    await saveSettings({ calendar: { ...c, gone: [...c.gone, i.google.id] } });
    pushSoon();
  }
}

/** Every change to an opportunity can change tonight's nudges. */
export async function saveOpportunity(o: Opportunity) {
  await save('opportunity', o);
  await refreshReminders().catch(() => {});
}
export async function deleteOpportunity(id: string) {
  await remove('opportunity', id);
  await refreshReminders().catch(() => {});
}

/** Ticks one entry wherever it is shown, by changing the single record behind it. */
export async function toggleEntry(e: Entry) {
  const d = useData.getState().data;
  const doneAt = e.done ? undefined : Date.now();
  switch (e.from) {
    case 'item': {
      const i = d.item[e.id];
      // `updatedAt` is left alone: Google has no idea of done, so there is nothing to send.
      if (i) await save('item', { ...i, doneAt });
      break;
    }
    case 'task': {
      const t = d.task[e.id];
      if (t) await save('task', { ...t, doneAt });
      break;
    }
    case 'opportunity': {
      const o = d.opportunity[e.id];
      if (o) await saveOpportunity({ ...o, stage: e.done ? 'saved' : 'applied' });
      break;
    }
  }
}
