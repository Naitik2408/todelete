import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp, useData } from '../../src/app-state';
import { loadAll, dayAgenda } from '../../src/features/agenda';
import { AgendaList } from '../../src/components/AgendaList';
import { Bar, Fab } from '../../src/components/bits';
import { ErrorState, IconButton, Loading } from '../../src/components/ui';
import { addDays, formatLongDate, parseLocalDate, startOfWeek, todayLocal, WEEKDAYS_SHORT } from '../../src/domain/dates';
import { colors, fonts, radius, space } from '../../src/theme';

export default function Today() {
  const { weekStart } = useApp();
  const today = todayLocal();
  const params = useLocalSearchParams<{ date?: string }>();
  const [date, setDate] = useState(params.date ?? today);
  const { data, error, reload } = useData(loadAll);
  const weekFrom = startOfWeek(date, weekStart);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekFrom, i));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 120 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkSoft, letterSpacing: 1.1, textTransform: 'uppercase' }}>
              {date === today ? 'Today' : date < today ? 'Looking back' : 'Looking ahead'}
            </Text>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 30, color: colors.ink, marginTop: 2 }}>{formatLongDate(date)}</Text>
          </View>
          <IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
        </View>

        {/* Week strip date selector */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.lg }}>
          <IconButton icon="chevron-back" label="Previous week" onPress={() => setDate(addDays(date, -7))} />
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between' }}>
            {days.map((d) => {
              const sel = d === date;
              const isToday = d === today;
              return (
                <Pressable key={d} onPress={() => setDate(d)} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={formatLongDate(d)} style={{ alignItems: 'center', paddingVertical: space.sm, width: 40, borderRadius: radius.md, backgroundColor: sel ? colors.ink : 'transparent' }}>
                  <Text style={{ fontSize: 11, color: sel ? colors.white : colors.inkFaint, fontWeight: '600' }}>{WEEKDAYS_SHORT[parseLocalDate(d).getDay()].slice(0, 2)}</Text>
                  <Text style={{ fontSize: 17, marginTop: 2, color: sel ? colors.white : colors.ink, fontWeight: isToday ? '800' : '500', textDecorationLine: isToday && !sel ? 'underline' : 'none' }}>{parseLocalDate(d).getDate()}</Text>
                </Pressable>
              );
            })}
          </View>
          <IconButton icon="chevron-forward" label="Next week" onPress={() => setDate(addDays(date, 7))} />
        </View>
        {date !== today && (
          <Pressable onPress={() => setDate(today)} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.lg }}>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>Back to today</Text>
          </Pressable>
        )}

        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? (
          <Loading />
        ) : (
          (() => {
            const agenda = dayAgenda(data, date, today);
            const { done, total } = agenda.summary;
            return (
              <>
                <View style={{ marginTop: space.lg, padding: space.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 40, color: colors.ink }}>{done}</Text>
                    <Text style={{ fontSize: 16, color: colors.inkSoft }}>of {total} done</Text>
                    <View style={{ flex: 1 }} />
                    <Pressable onPress={() => router.push(`/review/${date}`)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                      <Text style={{ color: colors.accent, fontWeight: '700' }}>Review day →</Text>
                    </Pressable>
                  </View>
                  <View style={{ marginTop: space.sm }}><Bar value={total ? done / total : null} /></View>
                  <Text style={{ marginTop: space.sm, fontSize: 12, color: colors.inkFaint }}>{total ? `${total - done} pending · tasks and habits` : 'No tasks or habits planned'}</Text>
                </View>
                <AgendaList agenda={agenda} date={date} today={today} all={data} />
              </>
            );
          })()
        )}
      </ScrollView>
      <Fab date={date} />
    </SafeAreaView>
  );
}
