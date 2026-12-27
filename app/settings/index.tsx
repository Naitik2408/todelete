import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useApp } from '../../src/app-state';
import { Badge, Body, Button, Group, Label, Section, Segmented } from '../../src/components/ui';
import { expoAdapter } from '../../src/features/reminders/expoAdapter';
import type { PermissionState } from '../../src/features/reminders/reconcile';
import { colors, radius, space } from '../../src/theme';

export default function Settings() {
  const { weekStart, setWeekStart } = useApp();
  const [perm, setPerm] = useState<PermissionState | null>(null);

  useEffect(() => {
    expoAdapter.getPermission().then(setPerm).catch(() => setPerm(null));
  }, []);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, paddingBottom: 48 }}>
      <View style={{ marginBottom: space.lg }}>
        <Label>Week starts on</Label>
        <Segmented
          options={[{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }]}
          value={String(weekStart)}
          onChange={(v) => setWeekStart(Number(v))}
        />
      </View>

      <Section title="Notifications">
        <Group>
          <Pressable
            onPress={() => router.push('/settings/notifications')}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', padding: space.lg, minHeight: 56 }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>Reminder status & test</Text>
              <Text style={{ fontSize: 13, color: colors.inkSoft, marginTop: 2 }}>Permissions, exact alarms, scheduled count</Text>
            </View>
            {perm && <Badge text={perm === 'granted' ? 'Allowed' : 'Off'} tone={perm === 'granted' ? 'accent' : 'danger'} />}
            <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} style={{ marginLeft: space.sm }} />
          </Pressable>
        </Group>
        <Button title="Open Android app settings" kind="secondary" icon="open-outline" onPress={() => Linking.openSettings()} style={{ marginTop: space.md }} />
      </Section>

      <Section title="Data & privacy">
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.sm }}>
          <Body>Everything you create stays on this device in a local SQLite database. Day by Day has no account, no cloud sync and sends no analytics.</Body>
          <Body soft style={{ fontSize: 13 }}>Uninstalling the app or losing this device may permanently lose your local data.</Body>
        </View>
      </Section>

      <Body soft style={{ marginTop: space.xl, fontSize: 12 }}>Day by Day v{Constants.expoConfig?.version ?? '1.0.0'}</Body>
    </ScrollView>
  );
}
