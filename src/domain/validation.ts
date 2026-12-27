import { combine, isValidDate, isValidTime, timeToMinutes } from './dates';

export type Errors = Record<string, string>;

export interface TaskInput {
  title: string;
  notes: string;
  due_date: string | null;
  due_time: string | null;
  reminder: { enabled: boolean; offset_minutes: number };
}

export interface HabitInput {
  title: string;
  notes: string;
  weekday_mask: number;
  reminder: { enabled: boolean; local_time: string | null };
}

export interface EventInput {
  title: string;
  notes: string;
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  reminder: { enabled: boolean; offset_minutes: number };
}

export function validateTask(t: TaskInput, now: Date = new Date(), requireFutureReminder = true): Errors {
  const e: Errors = {};
  if (!t.title.trim()) e.title = 'Give the task a title.';
  if (t.due_date && !isValidDate(t.due_date)) e.due_date = 'Invalid date.';
  if (t.due_time && !t.due_date) e.due_time = 'Pick a date before adding a time.';
  if (t.due_time && !isValidTime(t.due_time)) e.due_time = 'Invalid time.';
  if (t.reminder.enabled) {
    if (!t.due_date || !t.due_time) e.reminder = 'Reminders need a due date and time.';
    else if (requireFutureReminder && reminderTrigger(t.due_date, t.due_time, t.reminder.offset_minutes) <= now)
      e.reminder = 'That reminder time has already passed.';
  }
  return e;
}

export function validateHabit(h: HabitInput): Errors {
  const e: Errors = {};
  if (!h.title.trim()) e.title = 'Give the habit a title.';
  if ((h.weekday_mask & 0b1111111) === 0) e.weekday_mask = 'Choose at least one day.';
  if (h.reminder.enabled && !isValidTime(h.reminder.local_time)) e.reminder = 'Choose a reminder time.';
  return e;
}

export function validateEvent(ev: EventInput, now: Date = new Date(), requireFutureReminder = true): Errors {
  const e: Errors = {};
  if (!ev.title.trim()) e.title = 'Give the event a title.';
  if (!isValidDate(ev.event_date)) e.event_date = 'Events need a date.';
  if (!isValidTime(ev.start_time)) e.start_time = 'Events need a start time.';
  if (!isValidTime(ev.end_time)) e.end_time = 'Events need an end time.';
  if (isValidTime(ev.start_time) && isValidTime(ev.end_time) && timeToMinutes(ev.end_time) <= timeToMinutes(ev.start_time))
    e.end_time = 'End time must be after the start time.';
  if (ev.reminder.enabled && isValidDate(ev.event_date) && isValidTime(ev.start_time) && requireFutureReminder) {
    if (reminderTrigger(ev.event_date, ev.start_time, ev.reminder.offset_minutes) <= now) e.reminder = 'That reminder time has already passed.';
  }
  return e;
}

export function reminderTrigger(date: string, time: string, offsetMinutes: number): Date {
  return new Date(combine(date, time).getTime() - offsetMinutes * 60_000);
}

export const OFFSET_OPTIONS = [0, 5, 10, 15, 30, 60, 120, 1440];

export function describeOffset(min: number): string {
  if (min === 0) return 'At time';
  if (min < 60) return `${min} min before`;
  if (min < 1440) return `${min / 60} hr before`;
  return `${min / 1440} day before`;
}
