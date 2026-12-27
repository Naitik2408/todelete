import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../src/app-state';
import { Body, Button, Label, Segmented, TypeMark } from '../src/components/ui';
import { colors, fonts, space } from '../src/theme';

export default function Onboarding() {
  const { weekStart, setWeekStart, setOnboarded } = useApp();
  const [ws, setWs] = useState(String(weekStart));

  const finish = async (save: boolean) => {
    if (save) await setWeekStart(Number(ws));
    await setOnboarded();
    router.replace('/today');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.xl, flexGrow: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <Button title="Skip" kind="ghost" onPress={() => finish(false)} />
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: colors.ink, marginTop: space.xl }}>
          Day{'\n'}by Day
        </Text>
        <Body soft style={{ marginTop: space.lg, fontSize: 17, lineHeight: 25 }}>
          Plans become progress when they show up in your day. Keep everything on this phone — no account, no sign-in.
        </Body>

        <View style={{ marginTop: space.xxl, gap: space.lg }}>
          {(
            [
              ['task', 'Tasks', 'One-time things to finish, with an optional due date.'],
              ['habit', 'Habits', 'Daily or on chosen weekdays. Check in to build a streak.'],
              ['event', 'Events', 'Fixed times on your calendar. Shown in your schedule only.'],
            ] as const
          ).map(([t, title, body]) => (
            <View key={t} style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' }}>
              <View style={{ width: 20, paddingTop: 6, alignItems: 'center' }}><TypeMark type={t} size={12} /></View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink }}>{title}</Text>
                <Body soft>{body}</Body>
              </View>
            </View>
          ))}
        </View>

        <View style={{ marginTop: space.xxl }}>
          <Label>Your week starts on</Label>
          <Segmented options={[{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }]} value={ws} onChange={setWs} />
        </View>

        <View style={{ flex: 1 }} />
        <Button title="Start planning" onPress={() => finish(true)} style={{ marginTop: space.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}
