import { addDays, datesBetween, maskHas, weekday } from './dates';

export type ActivityType = 'task' | 'habit' | 'event';

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  due_date: string | null;
  due_time: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Habit {
  id: string;
  title: string;
  notes: string | null;
  archived_at: string | null;
  /** Local date of archive; occurrences on/after this date are not eligible. */
  archived_on: string | null;
  created_at: string;
  updated_at: string;
}

export interface HabitSchedule {
  id: string;
  habit_id: string;
  effective_from: string;
  /** Exclusive end date, null = open-ended. */
  effective_to: string | null;
  weekday_mask: number;
}

export interface HabitCheckin {
  habit_id: string;
  local_date: string;
  checked_at: string;
}

export interface EventItem {
  id: string;
  title: string;
  notes: string | null;
  event_date: string;
  start_time: string;
  end_time: string;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export function scheduleFor(schedules: HabitSchedule[], date: string): HabitSchedule | undefined {
  return schedules.find((s) => s.effective_from <= date && (s.effective_to === null || date < s.effective_to));
}

/** Whether a habit occurrence exists on a date, using the historical schedule version effective that day. */
export function isScheduled(habit: Pick<Habit, 'archived_on'>, schedules: HabitSchedule[], date: string): boolean {
  if (habit.archived_on && date >= habit.archived_on) return false;
  const s = scheduleFor(schedules, date);
  return !!s && maskHas(s.weekday_mask, weekday(date));
}

export interface Ratio {
  done: number;
  total: number;
  /** null when the denominator is zero ("no data"). */
  rate: number | null;
}

export function ratio(done: number, total: number): Ratio {
  return { done, total, rate: total === 0 ? null : done / total };
}

/** Task completion = completed tasks due in period / all tasks due in period. Undated tasks excluded. */
export function taskCompletion(tasks: Task[], from: string, to: string): Ratio {
  const due = tasks.filter((t) => t.due_date && t.due_date >= from && t.due_date <= to);
  return ratio(due.filter((t) => t.completed_at).length, due.length);
}

/**
 * Habit consistency = checked scheduled occurrences / eligible scheduled occurrences through today.
 * Future days are excluded; today counts only once checked in (the day is not over yet).
 */
export function habitConsistency(
  habit: Habit,
  schedules: HabitSchedule[],
  checkins: Set<string>,
  from: string,
  to: string,
  today: string,
): Ratio {
  const end = to < today ? to : today;
  let done = 0;
  let total = 0;
  if (from > end) return ratio(0, 0);
  for (const d of datesBetween(from, end)) {
    if (!isScheduled(habit, schedules, d)) continue;
    const checked = checkins.has(d);
    if (d === today && !checked) continue;
    total++;
    if (checked) done++;
  }
  return ratio(done, total);
}

/** Consecutive successful scheduled days ending today/yesterday. Unscheduled days are skipped; an unchecked today does not break the streak. */
export function habitStreak(habit: Habit, schedules: HabitSchedule[], checkins: Set<string>, today: string): number {
  if (schedules.length === 0) return 0;
  const earliest = schedules.reduce((m, s) => (s.effective_from < m ? s.effective_from : m), schedules[0].effective_from);
  let streak = 0;
  for (let d = today; d >= earliest; d = addDays(d, -1)) {
    if (!isScheduled(habit, schedules, d)) continue;
    if (checkins.has(d)) streak++;
    else if (d === today) continue;
    else break;
  }
  return streak;
}

export function bestStreak(habit: Habit, schedules: HabitSchedule[], checkins: Set<string>, today: string): number {
  if (schedules.length === 0) return 0;
  const earliest = schedules.reduce((m, s) => (s.effective_from < m ? s.effective_from : m), schedules[0].effective_from);
  let best = 0;
  let cur = 0;
  for (const d of datesBetween(earliest, today)) {
    if (!isScheduled(habit, schedules, d)) continue;
    if (checkins.has(d)) {
      cur++;
      best = Math.max(best, cur);
    } else if (d !== today) cur = 0;
  }
  return best;
}

/**
 * Prospective schedule edit. Returns the operations to perform on schedule versions.
 * If the current version started today (or later), it is replaced in place; otherwise it is closed and a new version starts today.
 */
export function planScheduleChange(
  current: HabitSchedule | undefined,
  newMask: number,
  today: string,
): { close?: { id: string; effective_to: string }; update?: { id: string; weekday_mask: number }; insert?: { effective_from: string; weekday_mask: number } } {
  if (!current) return { insert: { effective_from: today, weekday_mask: newMask } };
  if (current.weekday_mask === newMask) return {};
  if (current.effective_from >= today) return { update: { id: current.id, weekday_mask: newMask } };
  return { close: { id: current.id, effective_to: today }, insert: { effective_from: today, weekday_mask: newMask } };
}
