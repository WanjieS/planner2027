import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { PlannedReminder } from '../lib/reminders';

const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export async function askToNotify(): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Android only shows the permission prompt once a channel exists.
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Reminders', importance: Notifications.AndroidImportance.HIGH });
  }
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  return now.canAskAgain ? (await Notifications.requestPermissionsAsync()).granted : false;
}

let queue: Promise<unknown> = Promise.resolve();

/** Replaces every scheduled reminder with this plan. */
export function syncReminders(plan: PlannedReminder[]): Promise<void> {
  const T = Notifications.SchedulableTriggerInputTypes;
  const run = queue.then(async () => {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const r of plan) {
      const trigger: Notifications.SchedulableNotificationTriggerInput =
        'daily' in r
          ? { type: T.DAILY, channelId: CHANNEL, ...r.daily }
          : 'weekly' in r
            ? { type: T.WEEKLY, channelId: CHANNEL, ...r.weekly }
            : { type: T.DATE, channelId: CHANNEL, date: r.at };
      await Notifications.scheduleNotificationAsync({ identifier: r.id, content: { title: r.title, body: r.body, data: { go: r.go } }, trigger });
    }
  });
  queue = run.catch(() => {});
  return run;
}

/** Shown on the lock screen, so callers must never put amounts or names in here. */
export async function notifyNow(id: string, title: string, body: string) {
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  await Notifications.scheduleNotificationAsync({ identifier: id, content: { title, body }, trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null });
}

/** Tells which page a tapped reminder asks for, including the tap that started the app. */
export function onReminderTap(open: (page: string) => void): () => void {
  if (Platform.OS === 'web') return () => {};
  const read = (r: Notifications.NotificationResponse | null) => {
    const page = r?.notification.request.content.data?.go;
    if (typeof page === 'string') open(page);
  };
  read(Notifications.getLastNotificationResponse());
  Notifications.clearLastNotificationResponse();
  const sub = Notifications.addNotificationResponseReceivedListener(read);
  return () => sub.remove();
}
