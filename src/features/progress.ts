import { datesBetween } from '../domain/dates';
import { bestStreak, habitConsistency, habitStreak, isScheduled, ratio, taskCompletion, type Habit, type Ratio, type Task } from '../domain/model';
import type { AllData } from './agenda';

export interface DayPoint {
  date: string;
  done: number;
  total: number;
  future: boolean;
}

export interface PeriodStats {
  tasks: Ratio;
  habits: Ratio;
  perHabit: { habit: Habit; consistency: Ratio; streak: number; best: number }[];
  days: DayPoint[];
  completedUndated: number;
}

/** Events are intentionally excluded from every metric. */
export function periodStats(all: AllData, from: string, to: string, today: string): PeriodStats {
  const tasks = taskCompletion(all.tasks, from, to);
  const perHabit = all.habits
    .map((habit) => {
      const sch = all.schedulesByHabit.get(habit.id) ?? [];
      const ck = all.checkinSet.get(habit.id) ?? new Set<string>();
      return { habit, consistency: habitConsistency(habit, sch, ck, from, to, today), streak: habitStreak(habit, sch, ck, today), best: bestStreak(habit, sch, ck, today) };
    })
    .filter((h) => h.consistency.total > 0 || !h.habit.archived_at);
  const hd = perHabit.reduce((s, h) => s + h.consistency.done, 0);
  const ht = perHabit.reduce((s, h) => s + h.consistency.total, 0);
  const days = datesBetween(from, to).map((date) => {
    const r = dailyReview(all, date, today);
    return { date, done: r.tasksDone.length + r.habitsDone.length, total: r.tasksPlanned.length + r.habitsScheduled.length, future: date > today };
  });
  const completedUndated = all.tasks.filter((t) => !t.due_date && t.completed_at && t.completed_at.slice(0, 10) >= from && t.completed_at.slice(0, 10) <= to).length;
  return { tasks, habits: ratio(hd, ht), perHabit, days, completedUndated };
}

export interface DailyReview {
  tasksPlanned: Task[];
  tasksDone: Task[];
  habitsScheduled: Habit[];
  habitsDone: Habit[];
  habitsMissed: Habit[];
  habitsPending: Habit[];
  tasks: Ratio;
  habits: Ratio;
}

export function dailyReview(all: AllData, date: string, today: string): DailyReview {
  const tasksPlanned = all.tasks.filter((t) => t.due_date === date);
  const tasksDone = tasksPlanned.filter((t) => t.completed_at);
  const habitsScheduled = all.habits.filter((h) => isScheduled(h, all.schedulesByHabit.get(h.id) ?? [], date));
  const habitsDone = habitsScheduled.filter((h) => all.checkinSet.get(h.id)?.has(date));
  const notDone = habitsScheduled.filter((h) => !all.checkinSet.get(h.id)?.has(date));
  const habitsMissed = date < today ? notDone : [];
  const habitsPending = date >= today ? notDone : [];
  return { tasksPlanned, tasksDone, habitsScheduled, habitsDone, habitsMissed, habitsPending, tasks: ratio(tasksDone.length, tasksPlanned.length), habits: ratio(habitsDone.length, habitsScheduled.length) };
}

export function pct(r: Ratio): string {
  return r.rate === null ? 'No data' : `${Math.round(r.rate * 100)}%`;
}
