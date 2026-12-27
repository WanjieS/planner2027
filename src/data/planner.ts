import type { Entry } from '../lib/agenda';
import { newId } from '../lib/id';
import { dayKey } from '../lib/time';
import { refreshReminders } from './actions';
import { syncGoogleCalendar } from './connections';
import { remove, save, saveSettings, settings, useData } from './store';
import type { Content, Item } from './types';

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

/** Publishing keeps the fortnightly LinkedIn clock right, by logging the post as well. */
export async function setContentStage(c: Content, stage: Content['stage']) {
  const today = dayKey(new Date());
  await save('content', { ...c, stage, date: stage === 'published' ? (c.date && c.date < today ? c.date : today) : c.date });
  if (c.kind !== 'linkedin') return;
  const post = `content-${c.id}`;
  if (stage === 'published') await save('post', { id: post, topic: c.title, at: Date.now(), contentId: c.id });
  else if (useData.getState().data.post[post]) await remove('post', post);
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
    case 'content': {
      const c = d.content[e.id];
      if (c) await setContentStage(c, e.done ? 'scheduled' : 'published');
      break;
    }
    case 'opportunity': {
      const o = d.opportunity[e.id];
      if (o) await save('opportunity', { ...o, stage: e.done ? 'saved' : 'applied' });
      break;
    }
  }
}
