import React, { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useData } from '../../src/app-state';
import { loadAll } from '../../src/features/agenda';
import { useActions } from '../../src/features/actions';
import { Fab } from '../../src/components/bits';
import { ActivityRow, Chip, Display, EmptyState, ErrorState, Group, Loading, Section, Segmented } from '../../src/components/ui';
import { describeMask, formatDate, formatTime, todayLocal } from '../../src/domain/dates';
import { habitStreak, scheduleFor } from '../../src/domain/model';
import { colors, radius, space } from '../../src/theme';

type Tab = 'task' | 'habit' | 'event';

export default function Manage() {
  const [tab, setTab] = useState<Tab>('task');
  const [q, setQ] = useState('');
  const [showDone, setShowDone] = useState(false);
  const { data, error, reload } = useData(loadAll);
  const act = useActions();
  const today = todayLocal();
  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const open = (id: string) => router.push(`/activity/${id}`);
  const add = () => router.push({ pathname: '/activity/new', params: { type: tab } });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <Display>Manage</Display>
        <View style={{ marginTop: space.lg }}>
          <Segmented options={[{ value: 'task', label: 'Tasks' }, { value: 'habit', label: 'Habits' }, { value: 'event', label: 'Events' }]} value={tab} onChange={setTab} />
        </View>
        <View style={{ marginTop: space.md, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, paddingHorizontal: space.lg }}>
          <Ionicons name="search" size={18} color={colors.inkFaint} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search" placeholderTextColor={colors.inkFaint} accessibilityLabel="Search activities" style={{ flex: 1, minHeight: 48, marginLeft: space.sm, fontSize: 16, color: colors.ink }} />
          {q ? <Ionicons name="close-circle" size={18} color={colors.inkFaint} onPress={() => setQ('')} accessibilityLabel="Clear search" /> : null}
        </View>
        <View style={{ flexDirection: 'row', marginTop: space.md }}>
          <Chip label={tab === 'task' ? 'Show completed' : tab === 'habit' ? 'Show archived' : 'Show past & cancelled'} selected={showDone} onPress={() => setShowDone(!showDone)} />
        </View>

        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? (
          <Loading />
        ) : tab === 'task' ? (
          (() => {
            const all = data.tasks.filter((t) => match(t.title));
            const open_ = all.filter((t) => !t.completed_at);
            const done = all.filter((t) => t.completed_at).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
            if (!data.tasks.length) return <View style={{ marginTop: space.xl }}><EmptyState title="No tasks yet" body="One-time things you want to get done." action={{ label: 'Add task', onPress: add }} /></View>;
            return (
              <>
                <Section title="Open" count={open_.length}>
                  {open_.length ? (
                    <Group>
                      {open_.map((t) => (
                        <ActivityRow key={t.id} type="task" title={t.title} meta={t.due_date ? `${formatDate(t.due_date, today)}${t.due_time ? ` · ${formatTime(t.due_time)}` : ''}` : 'No date'} badge={t.due_date && t.due_date < today ? { text: 'Overdue', tone: 'danger' } : undefined} done={false} onToggle={() => act.toggleTask(t)} onPress={() => open(t.id)} />
                      ))}
                    </Group>
                  ) : (
                    <EmptyState title={q ? 'No matches' : 'All caught up'} />
                  )}
                </Section>
                {showDone && (
                  <Section title="Completed" count={done.length}>
                    {done.length ? <Group>{done.map((t) => <ActivityRow key={t.id} type="task" title={t.title} meta={t.due_date ? formatDate(t.due_date, today) : 'No date'} done onToggle={() => act.toggleTask(t)} onPress={() => open(t.id)} />)}</Group> : <EmptyState title="Nothing completed yet" />}
                  </Section>
                )}
              </>
            );
          })()
        ) : tab === 'habit' ? (
          (() => {
            const all = data.habits.filter((h) => match(h.title));
            const active = all.filter((h) => !h.archived_at);
            const archived = all.filter((h) => h.archived_at);
            if (!data.habits.length) return <View style={{ marginTop: space.xl }}><EmptyState title="No habits yet" body="Repeat daily or on chosen weekdays." action={{ label: 'Add habit', onPress: add }} /></View>;
            const meta = (id: string) => {
              const sch = data.schedulesByHabit.get(id) ?? [];
              const cur = scheduleFor(sch, today) ?? sch[sch.length - 1];
              const h = data.habits.find((x) => x.id === id)!;
              const streak = habitStreak(h, sch, data.checkinSet.get(id) ?? new Set(), today);
              return `${cur ? describeMask(cur.weekday_mask) : ''}${streak ? ` · ${streak} streak` : ''}`;
            };
            return (
              <>
                <Section title="Active" count={active.length}>
                  {active.length ? <Group>{active.map((h) => <ActivityRow key={h.id} type="habit" title={h.title} meta={meta(h.id)} onPress={() => open(h.id)} />)}</Group> : <EmptyState title={q ? 'No matches' : 'No active habits'} />}
                </Section>
                {showDone && (
                  <Section title="Archived" count={archived.length}>
                    {archived.length ? <Group>{archived.map((h) => <ActivityRow key={h.id} type="habit" title={h.title} meta="Archived · history kept" muted onPress={() => open(h.id)} />)}</Group> : <EmptyState title="No archived habits" />}
                  </Section>
                )}
              </>
            );
          })()
        ) : (
          (() => {
            const all = data.events.filter((e) => match(e.title));
            const upcoming = all.filter((e) => !e.cancelled_at && e.event_date >= today);
            const rest = all.filter((e) => e.cancelled_at || e.event_date < today).reverse();
            if (!data.events.length) return <View style={{ marginTop: space.xl }}><EmptyState title="No events yet" body="Appointments and plans with a set time." action={{ label: 'Add event', onPress: add }} /></View>;
            return (
              <>
                <Section title="Upcoming" count={upcoming.length}>
                  {upcoming.length ? <Group>{upcoming.map((e) => <ActivityRow key={e.id} type="event" title={e.title} meta={`${formatDate(e.event_date, today)} · ${formatTime(e.start_time)}–${formatTime(e.end_time)}`} onPress={() => open(e.id)} />)}</Group> : <EmptyState title={q ? 'No matches' : 'Nothing upcoming'} />}
                </Section>
                {showDone && (
                  <Section title="Past & cancelled" count={rest.length}>
                    {rest.length ? <Group>{rest.map((e) => <ActivityRow key={e.id} type="event" title={e.title} meta={`${formatDate(e.event_date, today)} · ${formatTime(e.start_time)}`} badge={e.cancelled_at ? { text: 'Cancelled', tone: 'neutral' } : undefined} muted onPress={() => open(e.id)} />)}</Group> : <EmptyState title="None" />}
                  </Section>
                )}
              </>
            );
          })()
        )}
      </ScrollView>
      <Fab />
    </SafeAreaView>
  );
}
