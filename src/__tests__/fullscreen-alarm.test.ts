import {
  cancelFullScreenAlarmTest,
  cancelKeyedFullScreenAlarm,
  getFullScreenIntentGranted,
  getOverlayGranted,
  isFullScreenAlarmSupported,
  listScheduledFullScreenAlarmKeys,
  openFullScreenIntentSettings,
  openOverlaySettings,
  scheduleFullScreenAlarmTest,
  scheduleKeyedFullScreenAlarm,
  type FullScreenAlarmNative,
} from '../features/reminders/fullScreenAlarm';

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));

function makeFakeNative(over: Partial<FullScreenAlarmNative> = {}): FullScreenAlarmNative {
  return {
    canUseFullScreenIntent: jest.fn(async () => true),
    openFullScreenIntentSettings: jest.fn(async () => undefined),
    canDrawOverlays: jest.fn(async () => true),
    openOverlaySettings: jest.fn(async () => undefined),
    scheduleFullScreenAlarm: jest.fn(async (delay) => new Date(Date.UTC(2026, 4, 10, 10, 0, delay)).toISOString()),
    cancelFullScreenAlarm: jest.fn(async () => undefined),
    scheduleKeyedAlarm: jest.fn(async (key) => `alarm:${key}`),
    cancelKeyedAlarm: jest.fn(async () => undefined),
    listScheduledAlarmKeys: jest.fn(async () => ['task:t1:2026-05-10T10:00:0:alarm']),
    ...over,
  };
}

describe('full-screen alarm wrapper', () => {
  test('reports unsupported and returns null when native module is absent', async () => {
    expect(isFullScreenAlarmSupported(null)).toBe(false);
    expect(await getFullScreenIntentGranted(null)).toBeNull();
    expect(await getOverlayGranted(null)).toBeNull();
    await expect(scheduleFullScreenAlarmTest(15, 'Test', 'Body', null)).rejects.toThrow(/Android/);
    await expect(cancelFullScreenAlarmTest(null)).resolves.toBeUndefined();
  });

  test('checks permissions, opens settings, schedules and cancels via native bridge', async () => {
    const fake = makeFakeNative();
    expect(isFullScreenAlarmSupported(fake)).toBe(true);
    expect(await getFullScreenIntentGranted(fake)).toBe(true);
    expect(await getOverlayGranted(fake)).toBe(true);

    await openFullScreenIntentSettings(fake);
    expect(fake.openFullScreenIntentSettings).toHaveBeenCalledTimes(1);
    await openOverlaySettings(fake);
    expect(fake.openOverlaySettings).toHaveBeenCalledTimes(1);

    const at = await scheduleFullScreenAlarmTest(15, '  Morning Habit  ', '  Wake up  ', fake);
    expect(fake.scheduleFullScreenAlarm).toHaveBeenCalledWith(15, 'Morning Habit', 'Wake up');
    expect(at.toISOString()).toBe('2026-05-10T10:00:15.000Z');

    await cancelFullScreenAlarmTest(fake);
    expect(fake.cancelFullScreenAlarm).toHaveBeenCalledTimes(1);

    const id = await scheduleKeyedFullScreenAlarm('task:t1:2026-05-10T10:00:0:alarm', at, 'Pay rent', 'Due now', fake);
    expect(id).toBe('alarm:task:t1:2026-05-10T10:00:0:alarm');
    expect(await listScheduledFullScreenAlarmKeys(fake)).toEqual(['task:t1:2026-05-10T10:00:0:alarm']);
    await cancelKeyedFullScreenAlarm('task:t1:2026-05-10T10:00:0:alarm', fake);
    expect(fake.cancelKeyedAlarm).toHaveBeenCalledTimes(1);
  });

  test('rejects invalid delay bounds', async () => {
    const fake = makeFakeNative();
    await expect(scheduleFullScreenAlarmTest(0, 'A', 'B', fake)).rejects.toThrow(/between 1 and 3600/);
    await expect(scheduleFullScreenAlarmTest(5000, 'A', 'B', fake)).rejects.toThrow(/between 1 and 3600/);
  });
});
