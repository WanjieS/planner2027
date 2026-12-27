import type { PlannedReminder } from '../lib/reminders';
export const askToNotify = async () => false;
export const syncReminders = async (_plan: PlannedReminder[]) => {};
export const notifyNow = async (_id: string, _title: string, _body: string) => {};
