import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp, useData } from '../../src/app-state';
import { loadAll } from '../../src/features/agenda';
import { periodStats, pct } from '../../src/features/progress';
import { Bar } from '../../src/components/bits';
import { Body, Display, EmptyState, ErrorState, IconButton, Loading, Section, Segmented } from '../../src/components/ui';
import { addDays, addMonths, endOfMonth, formatDate, monthLabel, parseLocalDate, startOfMonth, startOfWeek, todayLocal, WEEKDAYS_SHORT } from '../../src/domain/dates';
import type { Ratio } from '../../src/domain/model';
import { colors, fonts, radius, space } from '../../src/theme';

function Metric({ label, r, color, note }: { label: string; r: Ratio; color: string; note: string }) {
  return (
    <View style={{ flex: 1, padding: space.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }}>
      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</Text>
      <Text style={{ fontFamily: fonts.display, fontSize: r.rate === null ? 24 : 38, color: r.rate === null ? colors.inkFaint : colors.ink, marginTop: 4 }}>{pct(r)}</Text>
      <View style={{ marginVertical: space.sm }}><Bar value={r.rate} color={color} /></View>
      <Text style={{ fontSize: 13, color: colors.inkSoft }}>{r.total ? `${r.done} of ${r.total} ${note}` : `No ${note} yet`}</Text>
    </View>
  );
}

export default function Progress() {
  const { weekStart } = useApp();
  const today = todayLocal();
  const [mode, setMode] = useState<'week' | 'month'>('week');
  const [anchor, setAnchor] = useState(today);
  const { data, error, reload } = useData(loadAll);

  const from = mode === 'week' ? startOfWeek(anchor, weekStart) : startOfMonth(anchor);
  const to = mode === 'week' ? addDays(from, 6) : endOfMonth(anchor);
  const label = mode === 'week' ? `${formatDate(from, '')} – ${formatDate(to, '')}` : monthLabel(from);
  const shift = (n: number) => setAnchor(mode === 'week' ? addDays(from, 7 * n) : addMonths(from, n));
  const isCurrent = today >= from && today <= to;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 48 }}>
        <Display>Progress</Display>
        <View style={{ marginTop: space.lg }}>
          <Segmented options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} value={mode} onChange={(m) => { setMode(m); setAnchor(today); }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm }}>
          <IconButton icon="chevron-back" label={`Previous ${mode}`} onPress={() => shift(-1)} />
          <Pressable style={{ flex: 1, alignItems: 'center', minHeight: 44, justifyContent: 'center' }} onPress={() => setAnchor(today)} accessibilityRole="button" accessibilityLabel={`${label}. Tap for current ${mode}`}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{label}</Text>
            {!isCurrent && <Text style={{ fontSize: 12, color: colors.accent }}>Back to current</Text>}
          </Pressable>
          <IconButton icon="chevron-forward" label={`Next ${mode}`} onPress={() => shift(1)} />
        </View>

        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? (
          <Loading />
        ) : (
          (() => {
            const s = periodStats(data, from, to, today);
            const max = Math.max(1, ...s.days.map((d) => d.total));
            return (
              <>
                <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.md }}>
                  <Metric label="Tasks" r={s.tasks} color={colors.task} note="due tasks done" />
                  <Metric label="Habits" r={s.habits} color={colors.habit} note="check-ins" />
                </View>
                {s.completedUndated > 0 && <Body soft style={{ marginTop: space.sm, fontSize: 13 }}>+ {s.completedUndated} undated task{s.completedUndated > 1 ? 's' : ''} completed (not part of the rate).</Body>}

                <Section title={mode === 'week' ? 'Day by day' : 'This month'}>
                  <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg }}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: mode === 'week' ? space.md : 2 }}>
                      {s.days.map((d) => {
                        const h = d.total ? (d.total / max) * 110 : 0;
                        const fill = d.total ? d.done / d.total : 0;
                        return (
                          <Pressable key={d.date} onPress={() => router.push(`/review/${d.date}`)} accessibilityRole="button" accessibilityLabel={`${formatDate(d.date, today)}: ${d.done} of ${d.total} done. Open review`} style={{ flex: 1, height: 120, justifyContent: 'flex-end' }}>
                            {d.total ? (
                              <View style={{ height: h, borderRadius: 4, backgroundColor: d.future ? colors.surfaceAlt : colors.accentSoft, overflow: 'hidden', justifyContent: 'flex-end' }}>
                                {!d.future && <View style={{ height: h * fill, backgroundColor: colors.accent }} />}
                              </View>
                            ) : (
                              <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.line }} />
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                    <View style={{ flexDirection: 'row', gap: mode === 'week' ? space.md : 2, marginTop: 6 }}>
                      {s.days.map((d, i) => (
                        <Text key={d.date} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: d.date === today ? colors.ink : colors.inkFaint, fontWeight: d.date === today ? '800' : '500' }}>
                          {mode === 'week' ? WEEKDAYS_SHORT[parseLocalDate(d.date).getDay()].slice(0, 2) : i % 5 === 0 || i === s.days.length - 1 ? parseLocalDate(d.date).getDate() : ''}
                        </Text>
                      ))}
                    </View>
                    <Text style={{ fontSize: 12, color: colors.inkFaint, marginTop: space.sm }}>Bar height = planned tasks + habits; dark fill = done. Tap a day for its review.</Text>
                  </View>
                </Section>

                <Section title="Habits" count={s.perHabit.length}>
                  {s.perHabit.length === 0 ? (
                    <EmptyState title="No habits to measure" body="Add a habit to see consistency and streaks." action={{ label: 'Add habit', onPress: () => router.push({ pathname: '/activity/new', params: { type: 'habit' } }) }} />
                  ) : (
                    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }}>
                      {s.perHabit.map((h, i) => (
                        <Pressable key={h.habit.id} onPress={() => router.push(`/activity/${h.habit.id}`)} accessibilityRole="button" style={{ padding: space.lg, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                            <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink }} numberOfLines={2}>{h.habit.title}{h.habit.archived_at ? ' (archived)' : ''}</Text>
                            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{pct(h.consistency)}</Text>
                          </View>
                          <View style={{ marginVertical: space.sm }}><Bar value={h.consistency.rate} color={colors.habit} height={6} /></View>
                          <Text style={{ fontSize: 13, color: colors.inkSoft }}>
                            {h.consistency.done}/{h.consistency.total} scheduled days · Streak {h.streak} · Best {h.best}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </Section>

                <Section title="Daily Review">
                  <Pressable onPress={() => router.push(`/review/${today}`)} accessibilityRole="button" style={{ padding: space.lg, backgroundColor: colors.ink, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.display, fontSize: 20, color: colors.white }}>Review today</Text>
                      <Text style={{ color: '#CFC9BE', marginTop: 2 }}>What got done, what was missed</Text>
                    </View>
                    <Text style={{ color: colors.white, fontSize: 22 }}>→</Text>
                  </Pressable>
                </Section>

                <Body soft style={{ marginTop: space.xl, fontSize: 12 }}>
                  Events are not counted. Today counts only once checked in. Rescheduling or deleting tasks changes past task rates; habit history follows the schedule that was active on each day.
                </Body>
              </>
            );
          })()
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
