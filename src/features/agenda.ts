import type { Repo, Reminder } from '../db/repo';
import { isScheduled, type EventItem, type Habit, type HabitCheckin, type HabitSchedule, type Task } from '../domain/model';

export interface AllData {
  tasks: Task[];
  habits: Habit[];
  schedules: HabitSchedule[];
  checkins: HabitCheckin[];
  events: EventItem[];
  reminders: Reminder[];
  schedulesByHabit: Map<string, HabitSchedule[]>;
  checkinSet: Map<string, Set<string>>;
}

export async function loadAll(repo: Repo): Promise<AllData> {
  const [tasks, habits, schedules, checkins, events, reminders] = await Promise.all([
    repo.listTasks(), repo.listHabits(), repo.listSchedules(), repo.listCheckins(), repo.listEvents(), repo.listReminders(),
  ]);
  return index({ tasks, habits, schedules, checkins, events, reminders });
}

export function index(d: Omit<AllData, 'schedulesByHabit' | 'checkinSet'>): AllData {
  const schedulesByHabit = new Map<string, HabitSchedule[]>();
  for (const s of d.schedules) schedulesByHabit.set(s.habit_id, [...(schedulesByHabit.get(s.habit_id) ?? []), s]);
  const checkinSet = new Map<string, Set<string>>();
  for (const c of d.checkins) {
    if (!checkinSet.has(c.habit_id)) checkinSet.set(c.habit_id, new Set());
    checkinSet.get(c.habit_id)!.add(c.local_date);
  }
  return { ...d, schedulesByHabit, checkinSet };
}

export interface DayAgenda {
  overdue: Task[];
  tasks: Task[];
  habits: { habit: Habit; checked: boolean }[];
  events: EventItem[];
  undated: Task[];
  summary: { done: number; total: number };
}

export function dayAgenda(all: AllData, date: string, today: string): DayAgenda {
  const overdue = date === today ? all.tasks.filter((t) => !t.completed_at && t.due_date && t.due_date < today) : [];
  const tasks = all.tasks.filter((t) => t.due_date === date);
  const habits = all.habits
    .filter((h) => isScheduled(h, all.schedulesByHabit.get(h.id) ?? [], date))
    .map((habit) => ({ habit, checked: all.checkinSet.get(habit.id)?.has(date) ?? false }));
  const events = all.events.filter((e) => e.event_date === date && !e.cancelled_at).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const undated = date === today ? all.tasks.filter((t) => !t.due_date && !t.completed_at) : [];
  // Summary counts tasks due on the day and scheduled habits only (events never count, overdue/undated not double counted).
  const done = tasks.filter((t) => t.completed_at).length + habits.filter((h) => h.checked).length;
  return { overdue, tasks, habits, events, undated, summary: { done, total: tasks.length + habits.length } };
}

/** Which activity types appear on a date, for calendar indicators. */
export function dayMarkers(all: AllData, date: string): { task: boolean; habit: boolean; event: boolean } {
  return {
    task: all.tasks.some((t) => t.due_date === date),
    habit: all.habits.some((h) => isScheduled(h, all.schedulesByHabit.get(h.id) ?? [], date)),
    event: all.events.some((e) => e.event_date === date && !e.cancelled_at),
  };
}
