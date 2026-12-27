import type { PlannedReminder } from '../lib/reminders';
/** The preview says what a phone would say, but nothing is ever scheduled. */
export const askToNotify = async () => true;
export const syncReminders = async (_plan: PlannedReminder[]) => {};
export const notifyNow = async (_id: string, _title: string, _body: string) => {};
/** Nothing can be tapped in the preview. */
export const onReminderTap = (_open: (page: string) => void): (() => void) => () => {};
