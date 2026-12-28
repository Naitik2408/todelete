import { NativeModules, Platform } from 'react-native';

export interface FullScreenAlarmNative {
  canUseFullScreenIntent(): Promise<boolean>;
  openFullScreenIntentSettings(): Promise<void>;
  canDrawOverlays?(): Promise<boolean>;
  openOverlaySettings?(): Promise<void>;
  scheduleFullScreenAlarm(delaySeconds: number, title: string, body: string): Promise<string>;
  cancelFullScreenAlarm(): Promise<void>;
  scheduleKeyedAlarm?(key: string, triggerAtMs: number, title: string, body: string): Promise<string>;
  cancelKeyedAlarm?(key: string): Promise<void>;
  listScheduledAlarmKeys?(): Promise<string[]>;
}

function getNative(): FullScreenAlarmNative | null {
  if (Platform.OS !== 'android') return null;
  const mod = NativeModules?.FullScreenAlarm as FullScreenAlarmNative | undefined;
  return mod ?? null;
}

export function isFullScreenAlarmSupported(native: FullScreenAlarmNative | null = getNative()): boolean {
  return native !== null;
}

/** Returns true/false on Android, or null when unsupported (iOS/web/native module absent). */
export async function getFullScreenIntentGranted(native: FullScreenAlarmNative | null = getNative()): Promise<boolean | null> {
  if (!native) return null;
  try {
    return await native.canUseFullScreenIntent();
  } catch {
    return null;
  }
}

export async function openFullScreenIntentSettings(native: FullScreenAlarmNative | null = getNative()): Promise<void> {
  if (!native) return;
  await native.openFullScreenIntentSettings();
}

export async function getOverlayGranted(native: FullScreenAlarmNative | null = getNative()): Promise<boolean | null> {
  if (!native?.canDrawOverlays) return null;
  try {
    return await native.canDrawOverlays();
  } catch {
    return null;
  }
}

export async function openOverlaySettings(native: FullScreenAlarmNative | null = getNative()): Promise<void> {
  if (!native?.openOverlaySettings) return;
  await native.openOverlaySettings();
}

export async function scheduleFullScreenAlarmTest(
  delaySeconds: number,
  title = 'Day by Day strong reminder',
  body = 'Full-screen alarm feasibility test',
  native: FullScreenAlarmNative | null = getNative(),
): Promise<Date> {
  if (!native) throw new Error('Full-screen alarms are only supported on Android builds.');
  if (!Number.isFinite(delaySeconds) || delaySeconds < 1 || delaySeconds > 3600) {
    throw new Error('Delay must be between 1 and 3600 seconds.');
  }
  const iso = await native.scheduleFullScreenAlarm(Math.round(delaySeconds), title.trim() || 'Day by Day Alarm', body.trim());
  return new Date(iso);
}

export async function cancelFullScreenAlarmTest(native: FullScreenAlarmNative | null = getNative()): Promise<void> {
  if (!native) return;
  await native.cancelFullScreenAlarm();
}

export async function scheduleKeyedFullScreenAlarm(
  key: string,
  at: Date,
  title: string,
  body: string,
  native: FullScreenAlarmNative | null = getNative(),
): Promise<string | null> {
  if (!native?.scheduleKeyedAlarm) return null;
  return native.scheduleKeyedAlarm(key, at.getTime(), title, body);
}

export async function cancelKeyedFullScreenAlarm(key: string, native: FullScreenAlarmNative | null = getNative()): Promise<void> {
  if (!native?.cancelKeyedAlarm) return;
  await native.cancelKeyedAlarm(key);
}

export async function listScheduledFullScreenAlarmKeys(native: FullScreenAlarmNative | null = getNative()): Promise<string[]> {
  if (!native?.listScheduledAlarmKeys) return [];
  try {
    return await native.listScheduledAlarmKeys();
  } catch {
    return [];
  }
}
