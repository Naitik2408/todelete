import React from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useApp, useData } from '../../../src/app-state';
import type { Reminder, Repo } from '../../../src/db/repo';
import { Badge, Body, Button, Display, EmptyState, ErrorState, Label, Loading, TypeMark } from '../../../src/components/ui';
import { useActions } from '../../../src/features/actions';
import { addDays, describeMask, formatDate, formatTime, parseLocalDate, startOfWeek, todayLocal, toLocalDate, WEEKDAYS_SHORT } from '../../../src/domain/dates';
import { bestStreak, habitConsistency, habitStreak, isScheduled, scheduleFor, type ActivityType, type EventItem, type Habit, type HabitSchedule, type Task } from '../../../src/domain/model';
import { describeOffset } from '../../../src/domain/validation';
import { pct } from '../../../src/features/progress';
import { colors, radius, space, typeLabel } from '../../../src/theme';

type Loaded =
  | { type: null }
  | { type: 'task'; item: Task; reminder: Reminder | null }
  | { type: 'event'; item: EventItem; reminder: Reminder | null }
  | { type: 'habit'; item: Habit; reminder: Reminder | null; schedules: HabitSchedule[]; checkins: Set<string> };

async function load(repo: Repo, id: string): Promise<Loaded> {
  const type = await repo.findActivityType(id);
  if (!type) return { type: null };
  const reminder = await repo.getReminder(type, id);
  if (type === 'task') return { type, item: (await repo.getTask(id))!, reminder };
  if (type === 'event') return { type, item: (await repo.getEvent(id))!, reminder };
  const checkins = new Set((await repo.listCheckins()).filter((c) => c.habit_id === id).map((c) => c.local_date));
  return { type, item: (await repo.getHabit(id))!, reminder, schedules: await repo.listSchedules(id), checkins };
}

const STATUS_TEXT: Record<string, [string, 'accent' | 'warn' | 'danger' | 'neutral']> = {
  scheduled: ['Scheduled', 'accent'],
  pending: ['Pending', 'neutral'],
  disabled: ['Off', 'neutral'],
  permission_blocked: ['Blocked — notifications off', 'danger'],
  failed: ['Failed to schedule', 'danger'],
  past: ['Time passed', 'neutral'],
  inactive: ['Not active', 'neutral'],
};

function ReminderLine({ r, type, onFix }: { r: Reminder | null; type: ActivityType; onFix: () => void }) {
  if (!r || !r.enabled) return <Info label="Reminder" value="None" />;
  const [txt, tone] = STATUS_TEXT[r.status] ?? [r.status, 'neutral'];
  const when = type === 'habit' ? `At ${formatTime(r.local_time ?? '09:00')} on scheduled days` : describeOffset(r.offset_minutes ?? 0);
  return (
    <View style={{ paddingVertical: space.md }}>
      <Label>Reminder</Label>
      <Body>{when}</Body>
      <View style={{ flexDirection: 'row', marginTop: 6, gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }}>
        <Badge text={txt} tone={tone} />
        {r.delivery_mode === 'alarm' && <Badge text="Full-screen alarm" tone="warn" />}
        {(r.status === 'permission_blocked' || r.status === 'failed') && (
          <Pressable onPress={onFix} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>Fix</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ paddingVertical: space.md }}>
      <Label>{label}</Label>
      <Body>{value}</Body>
    </View>
  );
}

function HabitHistory({ habit, schedules, checkins, onToggle }: { habit: Habit; schedules: HabitSchedule[]; checkins: Set<string>; onToggle: (d: string) => void }) {
  const { weekStart } = useApp();
  const today = todayLocal();
  const start = addDays(startOfWeek(today, weekStart), -7 * 5);
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)));
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 4 }}>
        {weeks[0].map((d) => <Text key={d} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: colors.inkFaint }}>{WEEKDAYS_SHORT[parseLocalDate(d).getDay()].slice(0, 1)}</Text>)}
      </View>
      {weeks.map((wk, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
          {wk.map((d) => {
            const sched = isScheduled(habit, schedules, d);
            const done = checkins.has(d);
            const future = d > today;
            const label = `${formatDate(d, today)}: ${!sched ? 'not scheduled' : done ? 'done' : future ? 'upcoming' : d === today ? 'pending' : 'missed'}`;
            return (
              <Pressable
                key={d}
                disabled={future || (!sched && !done)}
                onPress={() => onToggle(d)}
                accessibilityRole="button"
                accessibilityLabel={label}
                style={{
                  flex: 1, aspectRatio: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: done ? colors.habit : sched && !future && d !== today ? colors.habitSoft : colors.surfaceAlt,
                  borderWidth: d === today ? 2 : 0, borderColor: colors.ink, opacity: !sched && !done ? 0.35 : 1,
                }}
              >
                <Text style={{ fontSize: 11, color: done ? colors.white : colors.inkSoft, fontWeight: '600' }}>{parseLocalDate(d).getDate()}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      <Text style={{ fontSize: 12, color: colors.inkFaint }}>Filled = done · tinted = missed · faded = not scheduled. Tap a past scheduled day to correct it.</Text>
    </View>
  );
}

export default function ActivityDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repo, changed } = useApp();
  const act = useActions();
  const { data, error, reload } = useData((r) => load(r, id), [id]);
  const today = todayLocal();

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (data.type === null)
    return (
      <View style={{ padding: space.lg }}>
        <Stack.Screen options={{ title: '' }} />
        <EmptyState title="This activity no longer exists" body="It may have been deleted." action={{ label: 'Go to Today', onPress: () => router.replace('/today') }} />
      </View>
    );

  const confirmDelete = (title: string, run: () => Promise<void>, extra = '') =>
    Alert.alert(`Delete “${title}”?`, `This permanently removes it${extra} and cancels its reminders. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await run();
            await changed();
            router.back();
          } catch (e) {
            Alert.alert('Could not delete', String(e));
          }
        },
      },
    ]);
  const doWith = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await changed();
    } catch (e) {
      Alert.alert('Could not save', String(e));
    }
  };
  const fix = () => router.push('/settings/notifications');
  const edit = () => router.push(`/activity/${id}/edit`);

  const header = (type: ActivityType, title: string, badge?: React.ReactNode) => (
    <View style={{ marginBottom: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <TypeMark type={type} />
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 1 }}>{typeLabel[type]}</Text>
        {badge}
      </View>
      <View style={{ marginTop: space.sm }}><Display size={28}>{title}</Display></View>
    </View>
  );
  const card = (children: React.ReactNode) => (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, paddingHorizontal: space.lg, marginBottom: space.lg }}>{children}</View>
  );

  let content: React.ReactNode;
  if (data.type === 'task') {
    const t = data.item;
    const overdue = !t.completed_at && t.due_date && t.due_date < today;
    const pickDate = () =>
      DateTimePickerAndroid.open({
        value: t.due_date ? parseLocalDate(t.due_date) : new Date(),
        mode: 'date',
        onChange: (e, d) => {
          if (e.type === 'set' && d) doWith(() => repo.rescheduleTask(t.id, toLocalDate(d), t.due_time));
        },
      });
    content = (
      <>
        {header('task', t.title, t.completed_at ? <Badge text="Completed" tone="accent" /> : overdue ? <Badge text="Overdue" tone="danger" /> : <Badge text="Open" tone="neutral" />)}
        {card(
          <>
            <Info label="Due" value={t.due_date ? `${formatDate(t.due_date, today)}${t.due_time ? ` at ${formatTime(t.due_time)}` : ''}` : 'No date'} />
            {t.completed_at && <Info label="Completed" value={new Date(t.completed_at).toLocaleString()} />}
            <ReminderLine r={data.reminder} type="task" onFix={fix} />
            {t.notes && <Info label="Notes" value={t.notes} />}
          </>,
        )}
        <Button title={t.completed_at ? 'Reopen task' : 'Mark complete'} icon={t.completed_at ? 'refresh' : 'checkmark'} onPress={() => act.toggleTask(t)} />
        {!t.completed_at && (
          <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.md }}>
            <Button title="Tomorrow" kind="secondary" icon="arrow-forward" style={{ flex: 1 }} onPress={() => doWith(() => repo.rescheduleTask(t.id, addDays(today, 1), t.due_time))} />
            <Button title="Pick date" kind="secondary" icon="calendar-outline" style={{ flex: 1 }} onPress={pickDate} />
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.md }}>
          <Button title="Edit" kind="secondary" icon="create-outline" style={{ flex: 1 }} onPress={edit} />
          <Button title="Delete" kind="danger" icon="trash-outline" style={{ flex: 1 }} onPress={() => confirmDelete(t.title, () => repo.deleteTask(t.id))} />
        </View>
      </>
    );
  } else if (data.type === 'event') {
    const e = data.item;
    content = (
      <>
        {header('event', e.title, e.cancelled_at ? <Badge text="Cancelled" tone="neutral" /> : undefined)}
        {card(
          <>
            <Info label="When" value={`${formatDate(e.event_date, today)}, ${formatTime(e.start_time)} – ${formatTime(e.end_time)}`} />
            <ReminderLine r={data.reminder} type="event" onFix={fix} />
            {e.notes && <Info label="Notes" value={e.notes} />}
          </>,
        )}
        <Body soft style={{ fontSize: 13, marginBottom: space.md }}>Events appear in your schedule and don’t affect progress.</Body>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Button title="Edit / reschedule" kind="secondary" icon="create-outline" style={{ flex: 1 }} onPress={edit} />
        </View>
        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.md }}>
          <Button
            title={e.cancelled_at ? 'Restore event' : 'Cancel event'}
            kind="secondary"
            icon={e.cancelled_at ? 'refresh' : 'close-circle-outline'}
            style={{ flex: 1 }}
            onPress={() =>
              e.cancelled_at
                ? doWith(() => repo.setEventCancelled(e.id, false))
                : Alert.alert(`Cancel “${e.title}”?`, 'It will be removed from your schedule and its reminder cancelled. The record is kept.', [
                    { text: 'Keep', style: 'cancel' },
                    { text: 'Cancel event', style: 'destructive', onPress: () => doWith(() => repo.setEventCancelled(e.id, true)) },
                  ])
            }
          />
          <Button title="Delete" kind="danger" icon="trash-outline" style={{ flex: 1 }} onPress={() => confirmDelete(e.title, () => repo.deleteEvent(e.id))} />
        </View>
      </>
    );
  } else {
    const h = data.item;
    const cur = scheduleFor(data.schedules, today) ?? data.schedules[data.schedules.length - 1];
    const streak = habitStreak(h, data.schedules, data.checkins, today);
    const best = bestStreak(h, data.schedules, data.checkins, today);
    const month = habitConsistency(h, data.schedules, data.checkins, addDays(today, -29), today, today);
    const scheduledToday = isScheduled(h, data.schedules, today);
    const doneToday = data.checkins.has(today);
    content = (
      <>
        {header('habit', h.title, h.archived_at ? <Badge text="Archived" tone="neutral" /> : undefined)}
        <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.lg }}>
          {[['Streak', String(streak)], ['Best', String(best)], ['30 days', pct(month)]].map(([k, v]) => (
            <View key={k} style={{ flex: 1, padding: space.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line }}>
              <Text style={{ fontSize: 12, color: colors.inkSoft, fontWeight: '600' }}>{k}</Text>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.ink, marginTop: 2 }}>{v}</Text>
            </View>
          ))}
        </View>
        {!h.archived_at && (
          <Button
            title={!scheduledToday && !doneToday ? 'Not scheduled today' : doneToday ? 'Checked in today — undo' : 'Check in for today'}
            icon={doneToday ? 'refresh' : 'checkmark'}
            disabled={!scheduledToday && !doneToday}
            onPress={() => act.toggleCheckin(h.id, today)}
          />
        )}
        <View style={{ marginTop: space.lg }}>{card(<View style={{ paddingVertical: space.lg }}><Label>Last 6 weeks</Label><HabitHistory habit={h} schedules={data.schedules} checkins={data.checkins} onToggle={(d) => act.toggleCheckin(h.id, d)} /></View>)}</View>
        {card(
          <>
            <Info label="Repeats" value={cur ? describeMask(cur.weekday_mask) : '—'} />
            {data.schedules.length > 1 && <Info label="Schedule history" value={data.schedules.map((s) => `${describeMask(s.weekday_mask)} from ${formatDate(s.effective_from, today)}`).join('\n')} />}
            <ReminderLine r={data.reminder} type="habit" onFix={fix} />
            {h.notes && <Info label="Notes" value={h.notes} />}
          </>,
        )}
        <View style={{ flexDirection: 'row', gap: space.md }}>
          {!h.archived_at && <Button title="Edit" kind="secondary" icon="create-outline" style={{ flex: 1 }} onPress={edit} />}
          <Button
            title={h.archived_at ? 'Restore habit' : 'Archive'}
            kind="secondary"
            icon="archive-outline"
            style={{ flex: 1 }}
            onPress={() =>
              h.archived_at
                ? doWith(() => repo.setArchived(h.id, false))
                : Alert.alert(`Archive “${h.title}”?`, 'It stops appearing and reminding from today. History and streaks are kept.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Archive', onPress: () => doWith(() => repo.setArchived(h.id, true)) },
                  ])
            }
          />
        </View>
        <Button title="Delete permanently" kind="danger" icon="trash-outline" style={{ marginTop: space.md }} onPress={() => confirmDelete(h.title, () => repo.deleteHabit(h.id), ' with all check-in history')} />
      </>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: '' }} />
      {content}
    </ScrollView>
  );
}
