import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { NotificationAdapter, PermissionState } from './reconcile';
import {
  cancelKeyedFullScreenAlarm,
  getFullScreenIntentGranted,
  listScheduledFullScreenAlarmKeys,
  scheduleKeyedFullScreenAlarm,
} from './fullScreenAlarm';

export const CHANNEL_ID = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    description: 'Task, habit and event reminders',
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
  });
}

function toState(p: Notifications.NotificationPermissionsStatus): PermissionState {
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(): Promise<PermissionState> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'denied';
  return toState(await Notifications.requestPermissionsAsync());
}

export async function getExactAlarmGranted(): Promise<boolean | null> {
  if (Platform.OS !== 'android') return null;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return null;
  }
}

/** Opens the system "Alarms & reminders" screen; only invoked from an explicit user action. */
export async function requestExactAlarm(): Promise<boolean | null> {
  if (Platform.OS !== 'android') return null;
  try {
    return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    return null;
  }
}

export const expoAdapter: NotificationAdapter = {
  async getPermission() {
    return toState(await Notifications.getPermissionsAsync());
  },
  async listScheduledIds() {
    const [notifIds, alarmKeys] = await Promise.all([
      Notifications.getAllScheduledNotificationsAsync().then((list) => list.map((n) => n.identifier)),
      listScheduledFullScreenAlarmKeys(),
    ]);
    return [...new Set([...notifIds, ...alarmKeys])];
  },
  async schedule({ id, at, title, body, activityId, mode }) {
    if (mode === 'alarm') {
      const canFullScreen = await getFullScreenIntentGranted();
      if (canFullScreen) {
        const alarmId = await scheduleKeyedFullScreenAlarm(id, at, title, body);
        if (alarmId) return alarmId;
      }
      // Graceful fallback: if full-screen intent is denied or unsupported, schedule a high-priority notification.
    }
    return Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body, data: { activityId, url: `/activity/${activityId}` } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
    });
  },
  async cancel(id) {
    await Promise.all([
      Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined),
      cancelKeyedFullScreenAlarm(id).catch(() => undefined),
    ]);
  },
};

/** Feasibility helper: schedules a one-off test notification `seconds` from now outside the reconciled set. */
export async function scheduleTestNotification(seconds: number) {
  await ensureChannel();
  const at = new Date(Date.now() + seconds * 1000);
  await Notifications.scheduleNotificationAsync({
    identifier: 'test:feasibility',
    content: { title: 'Day by Day test reminder', body: `Scheduled for ${at.toLocaleTimeString()}`, data: { scheduledFor: at.toISOString() } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
  });
  return at;
}
