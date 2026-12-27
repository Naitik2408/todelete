import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useData } from '../../src/app-state';
import { loadAll } from '../../src/features/agenda';
import { dailyReview, pct } from '../../src/features/progress';
import { useActions } from '../../src/features/actions';
import { Bar } from '../../src/components/bits';
import { ActivityRow, Body, Display, EmptyState, ErrorState, Group, IconButton, Loading, Section } from '../../src/components/ui';
import { addDays, formatLongDate, isValidDate, todayLocal } from '../../src/domain/dates';
import { colors, fonts, radius, space } from '../../src/theme';

export default function DailyReviewScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const today = todayLocal();
  const date = isValidDate(params.date) ? params.date : today;
  const { data, error, reload } = useData(loadAll);
  const act = useActions();

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconButton icon="chevron-back" label="Previous day" onPress={() => router.replace(`/review/${addDays(date, -1)}`)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Display size={22}>{formatLongDate(date)}</Display>
        </View>
        <IconButton icon="chevron-forward" label="Next day" onPress={() => router.replace(`/review/${addDays(date, 1)}`)} />
      </View>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        (() => {
          const r = dailyReview(data, date, today);
          const future = date > today;
          return (
            <>
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                {[
                  ['Tasks', r.tasks, colors.task],
                  ['Habits', r.habits, colors.habit],
                ].map(([label, ratio, color]) => (
                  <View key={label as string} style={{ flex: 1, padding: space.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 1 }}>{label as string}</Text>
                    <Text style={{ fontFamily: fonts.display, fontSize: 30, color: colors.ink, marginTop: 4 }}>{pct(ratio as typeof r.tasks)}</Text>
                    <View style={{ marginVertical: space.sm }}><Bar value={(ratio as typeof r.tasks).rate} color={color as string} /></View>
                    <Text style={{ fontSize: 13, color: colors.inkSoft }}>{(ratio as typeof r.tasks).done} of {(ratio as typeof r.tasks).total}</Text>
                  </View>
                ))}
              </View>

              {r.habitsMissed.length > 0 && (
                <Section title="Missed habits" count={r.habitsMissed.length}>
                  <Group>
                    {r.habitsMissed.map((h) => (
                      <ActivityRow key={h.id} type="habit" title={h.title} badge={{ text: 'Missed', tone: 'warn' }} done={false} onToggle={() => act.toggleCheckin(h.id, date)} onPress={() => router.push(`/activity/${h.id}`)} />
                    ))}
                  </Group>
                </Section>
              )}

              <Section title="Tasks" count={r.tasksPlanned.length}>
                {r.tasksPlanned.length ? (
                  <Group>
                    {r.tasksPlanned.map((t) => (
                      <ActivityRow key={t.id} type="task" title={t.title} done={!!t.completed_at} onToggle={() => act.toggleTask(t)} onPress={() => router.push(`/activity/${t.id}`)} />
                    ))}
                  </Group>
                ) : (
                  <EmptyState title="No tasks due this day" />
                )}
              </Section>

              <Section title="Habits" count={r.habitsScheduled.length}>
                {r.habitsScheduled.length ? (
                  <Group>
                    {r.habitsScheduled.map((h) => {
                      const done = r.habitsDone.some((x) => x.id === h.id);
                      return (
                        <ActivityRow key={h.id} type="habit" title={h.title} done={done} onToggle={future ? undefined : () => act.toggleCheckin(h.id, date)} onPress={() => router.push(`/activity/${h.id}`)} />
                      );
                    })}
                  </Group>
                ) : (
                  <EmptyState title="No habits scheduled" />
                )}
              </Section>

              <Body soft style={{ marginTop: space.xl, fontSize: 12 }}>Events are excluded from daily review counts.</Body>
            </>
          );
        })()
      )}
    </ScrollView>
  );
}
