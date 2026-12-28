import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { Badge, Body, Button, Label, Section } from '../../src/components/ui';
import { expoAdapter, getExactAlarmGranted, requestExactAlarm, requestPermission, scheduleTestNotification } from '../../src/features/reminders/expoAdapter';
import {
  cancelFullScreenAlarmTest,
  getFullScreenIntentGranted,
  getOverlayGranted,
  openFullScreenIntentSettings,
  openOverlaySettings,
  scheduleFullScreenAlarmTest,
} from '../../src/features/reminders/fullScreenAlarm';
import type { PermissionState } from '../../src/features/reminders/reconcile';
import { colors, radius, space } from '../../src/theme';

export default function NotificationSettings() {
  const { changed, lastReconcile } = useApp();
  const [perm, setPerm] = useState<PermissionState>('undetermined');
  const [exact, setExact] = useState<boolean | null>(null);
  const [fullScreen, setFullScreen] = useState<boolean | null>(null);
  const [overlay, setOverlay] = useState<boolean | null>(null);
  const [osCount, setOsCount] = useState<number>(0);
  const [testAt, setTestAt] = useState<string | null>(null);
  const [alarmAt, setAlarmAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const [p, ex, fs, ov, ids] = await Promise.all([
      expoAdapter.getPermission().catch(() => 'denied' as PermissionState),
      getExactAlarmGranted(),
      getFullScreenIntentGranted(),
      getOverlayGranted(),
      expoAdapter.listScheduledIds().catch(() => []),
    ]);
    setPerm(p);
    setExact(ex);
    setFullScreen(fs);
    setOverlay(ov);
    setOsCount(ids.length);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh, lastReconcile]);

  const askPerm = async () => {
    const p = await requestPermission();
    setPerm(p);
    if (p === 'denied') Linking.openSettings();
    await changed();
    await refresh();
  };

  const askExact = async () => {
    const granted = await requestExactAlarm();
    setExact(granted);
    await changed();
    await refresh();
  };

  const askFullScreen = async () => {
    try {
      await openFullScreenIntentSettings();
    } catch {
      Linking.openSettings();
    }
  };

  const askOverlay = async () => {
    try {
      await openOverlaySettings();
    } catch {
      Linking.openSettings();
    }
  };

  const runTest = async () => {
    setBusy(true);
    try {
      const p = await requestPermission();
      setPerm(p);
      if (p !== 'granted') {
        Alert.alert('Permission needed', 'Allow notifications first to send a test reminder.');
        return;
      }
      const at = await scheduleTestNotification(15);
      setTestAt(at.toLocaleTimeString());
      await refresh();
    } catch (e) {
      Alert.alert('Test failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runFullScreenAlarm = async () => {
    setBusy(true);
    try {
      const p = await requestPermission();
      setPerm(p);
      if (p !== 'granted') {
        Alert.alert('Permission needed', 'Allow notifications first to test the full-screen alarm.');
        return;
      }
      const at = await scheduleFullScreenAlarmTest(
        15,
        'Habit / Task Alarm Test',
        'Strong full-screen reminder test · tap Dismiss or Snooze',
      );
      setAlarmAt(at.toLocaleTimeString());
      await refresh();
    } catch (e) {
      Alert.alert('Full-screen alarm failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const cancelAlarm = async () => {
    setBusy(true);
    try {
      await cancelFullScreenAlarmTest();
      setAlarmAt(null);
    } catch (e) {
      Alert.alert('Cancel failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const sync = async () => {
    setBusy(true);
    try {
      await changed();
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, paddingBottom: 48 }}>
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Label style={{ marginBottom: 0 }}>Notification permission</Label>
          <Badge text={perm === 'granted' ? 'Allowed' : perm === 'denied' ? 'Blocked' : 'Not asked'} tone={perm === 'granted' ? 'accent' : 'danger'} />
        </View>
        {perm !== 'granted' && <Button title={perm === 'denied' ? 'Open system settings' : 'Allow notifications'} onPress={askPerm} />}

        {exact !== null && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
            <Label style={{ marginBottom: 0 }}>Exact alarms</Label>
            <Badge text={exact ? 'Allowed' : 'Inexact / restricted'} tone={exact ? 'accent' : 'warn'} />
          </View>
        )}
        {exact === false && (
          <Button title="Allow exact alarms" kind="secondary" onPress={askExact} />
        )}

        {fullScreen !== null && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
            <Label style={{ marginBottom: 0 }}>Full-screen alarms (lock screen)</Label>
            <Badge text={fullScreen ? 'Allowed' : 'Needs permission'} tone={fullScreen ? 'accent' : 'warn'} />
          </View>
        )}
        {fullScreen === false && (
          <Button title="Allow full-screen alarms" kind="secondary" onPress={askFullScreen} />
        )}

        {overlay !== null && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
            <Label style={{ marginBottom: 0 }}>Display over other apps</Label>
            <Badge text={overlay ? 'Allowed' : 'Needs permission'} tone={overlay ? 'accent' : 'warn'} />
          </View>
        )}
        {overlay === false && (
          <Button title="Allow display over other apps" kind="secondary" onPress={askOverlay} />
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
          <Label style={{ marginBottom: 0 }}>Scheduled on device</Label>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{osCount}</Text>
        </View>
      </View>

      <Section title="Standard notification test">
        <View style={{ gap: space.md }}>
          <Button title="Send test reminder in 15 seconds" icon="notifications-outline" onPress={runTest} loading={busy} />
          {testAt && <Body soft>Test reminder scheduled for {testAt}. Lock the screen or background the app to verify delivery.</Body>}
        </View>
      </Section>

      <Section title="Full-screen alarm test">
        <View style={{ gap: space.md }}>
          <Button title="Test full-screen alarm in 15 seconds" icon="alarm-outline" onPress={runFullScreenAlarm} loading={busy} />
          {alarmAt && (
            <>
              <Body soft>Full-screen alarm scheduled for {alarmAt}. Lock your screen now to verify wake-screen, alarm sound, vibration, and Dismiss / Snooze.</Body>
              <Button title="Cancel test alarm" kind="secondary" icon="close-circle-outline" onPress={cancelAlarm} loading={busy} />
            </>
          )}
        </View>
      </Section>

      <Section title="Sync & system settings">
        <View style={{ gap: space.md }}>
          <Button title="Re-sync all reminders" kind="secondary" icon="refresh" onPress={sync} loading={busy} />
          <Button title="Open Android app settings" kind="secondary" icon="open-outline" onPress={() => Linking.openSettings()} />
        </View>
      </Section>

      <Section title="Reliability notes">
        <Body soft style={{ fontSize: 13 }}>
          Reminders and full-screen alarms are scheduled locally on your device. Android 14+ may require enabling “Full-screen notifications” in system settings for full-screen alarms to appear over the lock screen. Battery saver, OEM background restrictions, or force-stopping the app can still delay or prevent delivery.
        </Body>
      </Section>
    </ScrollView>
  );
}
