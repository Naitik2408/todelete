import React from 'react';
import { router } from 'expo-router';
import { ActivityRow, EmptyState, Group, Section } from './ui';
import type { DayAgenda } from '../features/agenda';
import { useActions } from '../features/actions';
import { describeMask, formatDate, formatTime } from '../domain/dates';
import type { AllData } from '../features/agenda';
import { scheduleFor } from '../domain/model';

export function AgendaList({ agenda, date, today, all }: { agenda: DayAgenda; date: string; today: string; all: AllData }) {
  const act = useActions();
  const open = (id: string) => router.push(`/activity/${id}`);
  const empty = !agenda.overdue.length && !agenda.tasks.length && !agenda.habits.length && !agenda.events.length && !agenda.undated.length;
  const future = date > today;

  if (empty)
    return (
      <Section title="Plan">
        <EmptyState
          title={date === today ? 'A clear day' : `Nothing on ${formatDate(date, today)}`}
          body="Add a task, habit or event to fill it in."
          action={{ label: 'Add activity', onPress: () => router.push({ pathname: '/activity/new', params: { date } }) }}
        />
      </Section>
    );

  return (
    <>
      {agenda.overdue.length > 0 && (
        <Section title="Overdue" count={agenda.overdue.length}>
          <Group>
            {agenda.overdue.map((t) => (
              <ActivityRow key={t.id} type="task" title={t.title} meta={`Due ${formatDate(t.due_date!, today)}${t.due_time ? ` · ${formatTime(t.due_time)}` : ''}`} badge={{ text: 'Overdue', tone: 'danger' }} done={false} onToggle={() => act.toggleTask(t)} onPress={() => open(t.id)} />
            ))}
          </Group>
        </Section>
      )}
      {agenda.events.length > 0 && (
        <Section title="Schedule" count={agenda.events.length}>
          <Group>
            {agenda.events.map((e) => (
              <ActivityRow key={e.id} type="event" title={e.title} meta={`${formatTime(e.start_time)} – ${formatTime(e.end_time)}`} onPress={() => open(e.id)} />
            ))}
          </Group>
        </Section>
      )}
      {agenda.tasks.length > 0 && (
        <Section title="Tasks" count={agenda.tasks.length}>
          <Group>
            {agenda.tasks.map((t) => (
              <ActivityRow key={t.id} type="task" title={t.title} meta={t.due_time ? formatTime(t.due_time) : 'Any time'} done={!!t.completed_at} onToggle={() => act.toggleTask(t)} onPress={() => open(t.id)} />
            ))}
          </Group>
        </Section>
      )}
      {agenda.habits.length > 0 && (
        <Section title="Habits" count={agenda.habits.length}>
          <Group>
            {agenda.habits.map(({ habit, checked }) => {
              const s = scheduleFor(all.schedulesByHabit.get(habit.id) ?? [], date);
              const missed = !checked && date < today;
              return (
                <ActivityRow
                  key={habit.id}
                  type="habit"
                  title={habit.title}
                  meta={s ? describeMask(s.weekday_mask) : undefined}
                  badge={missed ? { text: 'Missed', tone: 'warn' } : undefined}
                  done={checked}
                  onToggle={future ? undefined : () => act.toggleCheckin(habit.id, date)}
                  onPress={() => open(habit.id)}
                />
              );
            })}
          </Group>
        </Section>
      )}
      {agenda.undated.length > 0 && (
        <Section title="No date" count={agenda.undated.length}>
          <Group>
            {agenda.undated.map((t) => (
              <ActivityRow key={t.id} type="task" title={t.title} done={false} onToggle={() => act.toggleTask(t)} onPress={() => open(t.id)} />
            ))}
          </Group>
        </Section>
      )}
    </>
  );
}
