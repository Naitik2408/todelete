import { addDays, combine, formatTime } from '../../domain/dates';
import { isScheduled, type EventItem, type Habit, type HabitCheckin, type HabitSchedule, type Task } from '../../domain/model';
import { reminderTrigger } from '../../domain/validation';
import type { Reminder, ReminderStatus } from '../../db/repo';

export interface DesiredNotification {
  key: string;
  reminderId: string;
  activityId: string;
  triggerAt: Date;
  title: string;
  body: string;
  mode: 'notification' | 'alarm';
}

export interface PlanInput {
  reminders: Reminder[];
  tasks: Task[];
  habits: Habit[];
  schedules: HabitSchedule[];
  checkins: HabitCheckin[];
  events: EventItem[];
}

/** Number of days ahead that recurring habit reminders are materialised as individual one-shot alarms. Refreshed on every launch/foreground. */
export const HABIT_HORIZON_DAYS = 14;

/**
 * Pure planning: computes the set of notifications that should exist right now plus a status per reminder.
 * Occurrence keys are stable so repeated reconciliation never creates duplicates.
 */
export function planReminders(input: PlanInput, now: Date, today: string): { desired: DesiredNotification[]; status: Map<string, ReminderStatus> } {
  const desired: DesiredNotification[] = [];
  const status = new Map<string, ReminderStatus>();
  const tasks = new Map(input.tasks.map((t) => [t.id, t]));
  const habits = new Map(input.habits.map((h) => [h.id, h]));
  const events = new Map(input.events.map((e) => [e.id, e]));
  const checked = new Set(input.checkins.map((c) => `${c.habit_id}|${c.local_date}`));

  for (const r of input.reminders) {
    if (!r.enabled) {
      status.set(r.id, 'disabled');
      continue;
    }
    const mode = r.delivery_mode === 'alarm' ? 'alarm' : 'notification';
    if (r.activity_type === 'task') {
      const t = tasks.get(r.activity_id);
      if (!t || t.completed_at || !t.due_date || !t.due_time) {
        status.set(r.id, 'inactive');
        continue;
      }
      const at = reminderTrigger(t.due_date, t.due_time, r.offset_minutes ?? 0);
      if (at <= now) {
        status.set(r.id, 'past');
        continue;
      }
      desired.push({ key: `task:${t.id}:${t.due_date}T${t.due_time}:${r.offset_minutes ?? 0}:${mode}`, reminderId: r.id, activityId: t.id, triggerAt: at, title: t.title, body: `Task due at ${formatTime(t.due_time)}`, mode });
      status.set(r.id, 'scheduled');
    } else if (r.activity_type === 'event') {
      const e = events.get(r.activity_id);
      if (!e || e.cancelled_at) {
        status.set(r.id, 'inactive');
        continue;
      }
      const at = reminderTrigger(e.event_date, e.start_time, r.offset_minutes ?? 0);
      if (at <= now) {
        status.set(r.id, 'past');
        continue;
      }
      desired.push({ key: `event:${e.id}:${e.event_date}T${e.start_time}:${r.offset_minutes ?? 0}:${mode}`, reminderId: r.id, activityId: e.id, triggerAt: at, title: e.title, body: `${formatTime(e.start_time)} – ${formatTime(e.end_time)}`, mode });
      status.set(r.id, 'scheduled');
    } else {
      const h = habits.get(r.activity_id);
      if (!h || h.archived_at || !r.local_time) {
        status.set(r.id, 'inactive');
        continue;
      }
      const sched = input.schedules.filter((s) => s.habit_id === h.id);
      let any = false;
      for (let i = 0; i < HABIT_HORIZON_DAYS; i++) {
        const d = addDays(today, i);
        if (!isScheduled(h, sched, d)) continue;
        if (checked.has(`${h.id}|${d}`)) continue; // suppress reminders for occurrences already done
        const at = combine(d, r.local_time);
        if (at <= now) continue;
        desired.push({ key: `habit:${h.id}:${d}T${r.local_time}:${mode}`, reminderId: r.id, activityId: h.id, triggerAt: at, title: h.title, body: 'Time for your habit', mode });
        any = true;
      }
      status.set(r.id, any ? 'scheduled' : 'past');
    }
  }
  return { desired, status };
}
