import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { AppProvider, useBoot } from '../src/app-state';
import { ErrorState, Loading, SnackbarProvider } from '../src/components/ui';
import { colors, fonts } from '../src/theme';

function useNotificationRouting(ready: boolean) {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !last) return;
    const id = last.notification.request.content.data?.activityId;
    if (typeof id === 'string') router.push(`/activity/${id}`);
  }, [ready, last]);
}

export default function RootLayout() {
  const { boot, retry } = useBoot();
  useNotificationRouting(boot.state === 'ready');

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {boot.state === 'loading' && <View style={{ flex: 1, backgroundColor: colors.bg }}><Loading /></View>}
      {boot.state === 'error' && (
        <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
          <ErrorState message={`The local database could not be opened (${boot.message}).`} onRetry={retry} />
        </View>
      )}
      {boot.state === 'ready' && (
        <AppProvider repo={boot.repo} initialWeekStart={boot.weekStart} initialOnboarded={boot.onboarded}>
          <SnackbarProvider>
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.bg },
                headerShadowVisible: false,
                headerTintColor: colors.ink,
                headerTitleStyle: { fontFamily: fonts.display },
                contentStyle: { backgroundColor: colors.bg },
              }}
            >
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="onboarding" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="activity/new" options={{ title: 'New', presentation: 'modal' }} />
              <Stack.Screen name="activity/[id]/index" options={{ title: '' }} />
              <Stack.Screen name="activity/[id]/edit" options={{ title: 'Edit' }} />
              <Stack.Screen name="review/[date]" options={{ title: 'Daily Review' }} />
              <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
              <Stack.Screen name="settings/notifications" options={{ title: 'Reminders' }} />
            </Stack>
          </SnackbarProvider>
        </AppProvider>
      )}
    </SafeAreaProvider>
  );
}
