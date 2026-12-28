import type { Db } from './schema';
import type { ActivityType, EventItem, Habit, HabitCheckin, HabitSchedule, Task } from '../domain/model';
import { planScheduleChange, scheduleFor } from '../domain/model';
import { todayLocal } from '../domain/dates';

export type ReminderDeliveryMode = 'notification' | 'alarm';

export interface Reminder {
  id: string;
  activity_type: ActivityType;
  activity_id: string;
  offset_minutes: number | null;
  local_time: string | null;
  enabled: number;
  status: ReminderStatus;
  delivery_mode: ReminderDeliveryMode;
}

export type ReminderStatus = 'pending' | 'scheduled' | 'disabled' | 'permission_blocked' | 'failed' | 'past' | 'inactive';

export interface NotificationInstance {
  id: string;
  reminder_id: string;
  occurrence_key: string;
  platform_id: string | null;
  trigger_at: string;
  status: string;
}

export type ReminderInput = {
  enabled: boolean;
  offset_minutes?: number | null;
  local_time?: string | null;
  delivery_mode?: ReminderDeliveryMode;
};

let idGen: () => string = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export function setIdGenerator(fn: () => string) {
  idGen = fn;
}
const nowIso = () => new Date().toISOString();
const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

export class Repo {
  constructor(private db: Db) {}

  // ---------- Tasks ----------
  listTasks() {
    return this.db.getAllAsync<Task>('SELECT * FROM tasks ORDER BY due_date IS NULL, due_date, due_time IS NULL, due_time, created_at');
  }
  getTask(id: string) {
    return this.db.getFirstAsync<Task>('SELECT * FROM tasks WHERE id = ?', id);
  }
  async saveTask(
    input: { id?: string; title: string; notes?: string | null; due_date: string | null; due_time: string | null },
    reminder: ReminderInput,
  ): Promise<string> {
    const id = input.id ?? idGen();
    const ts = nowIso();
    await this.db.withTransactionAsync(async () => {
      if (input.id) {
        await this.db.runAsync(
          'UPDATE tasks SET title=?, notes=?, due_date=?, due_time=?, updated_at=? WHERE id=?',
          input.title.trim(), clean(input.notes), input.due_date, input.due_date ? input.due_time : null, ts, id,
        );
      } else {
        await this.db.runAsync(
          'INSERT INTO tasks (id,title,notes,due_date,due_time,completed_at,created_at,updated_at) VALUES (?,?,?,?,?,NULL,?,?)',
          id, input.title.trim(), clean(input.notes), input.due_date, input.due_date ? input.due_time : null, ts, ts,
        );
      }
      await this.upsertReminder('task', id, reminder);
    });
    return id;
  }
  async setTaskCompleted(id: string, completed: boolean) {
    await this.db.runAsync('UPDATE tasks SET completed_at=?, updated_at=? WHERE id=?', completed ? nowIso() : null, nowIso(), id);
  }
  async rescheduleTask(id: string, due_date: string | null, due_time: string | null) {
    await this.db.runAsync('UPDATE tasks SET due_date=?, due_time=?, updated_at=? WHERE id=?', due_date, due_date ? due_time : null, nowIso(), id);
  }
  async deleteTask(id: string) {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync("DELETE FROM reminders WHERE activity_type='task' AND activity_id=?", id);
      await this.db.runAsync('DELETE FROM tasks WHERE id=?', id);
    });
  }

  // ---------- Habits ----------
  listHabits(includeArchived = true) {
    return this.db.getAllAsync<Habit>(
      `SELECT * FROM habits ${includeArchived ? '' : 'WHERE archived_at IS NULL'} ORDER BY archived_at IS NOT NULL, created_at`,
    );
  }
  getHabit(id: string) {
    return this.db.getFirstAsync<Habit>('SELECT * FROM habits WHERE id = ?', id);
  }
  listSchedules(habitId?: string) {
    return habitId
      ? this.db.getAllAsync<HabitSchedule>('SELECT * FROM habit_schedules WHERE habit_id=? ORDER BY effective_from', habitId)
      : this.db.getAllAsync<HabitSchedule>('SELECT * FROM habit_schedules ORDER BY effective_from');
  }
  listCheckins(from?: string, to?: string) {
    return from && to
      ? this.db.getAllAsync<HabitCheckin>('SELECT * FROM habit_checkins WHERE local_date BETWEEN ? AND ?', from, to)
      : this.db.getAllAsync<HabitCheckin>('SELECT * FROM habit_checkins');
  }
  async saveHabit(
    input: { id?: string; title: string; notes?: string | null; weekday_mask: number },
    reminder: ReminderInput,
    today: string = todayLocal(),
  ): Promise<string> {
    const id = input.id ?? idGen();
    const ts = nowIso();
    await this.db.withTransactionAsync(async () => {
      if (input.id) {
        await this.db.runAsync('UPDATE habits SET title=?, notes=?, updated_at=? WHERE id=?', input.title.trim(), clean(input.notes), ts, id);
        const schedules = await this.listSchedules(id);
        const current = scheduleFor(schedules, today) ?? schedules.find((s) => s.effective_to === null);
        const plan = planScheduleChange(current, input.weekday_mask, today);
        if (plan.close) await this.db.runAsync('UPDATE habit_schedules SET effective_to=? WHERE id=?', plan.close.effective_to, plan.close.id);
        if (plan.update) await this.db.runAsync('UPDATE habit_schedules SET weekday_mask=? WHERE id=?', plan.update.weekday_mask, plan.update.id);
        if (plan.insert)
          await this.db.runAsync(
            'INSERT INTO habit_schedules (id,habit_id,effective_from,effective_to,weekday_mask) VALUES (?,?,?,NULL,?)',
            idGen(), id, plan.insert.effective_from, plan.insert.weekday_mask,
          );
      } else {
        await this.db.runAsync(
          'INSERT INTO habits (id,title,notes,archived_at,archived_on,created_at,updated_at) VALUES (?,?,?,NULL,NULL,?,?)',
          id, input.title.trim(), clean(input.notes), ts, ts,
        );
        await this.db.runAsync(
          'INSERT INTO habit_schedules (id,habit_id,effective_from,effective_to,weekday_mask) VALUES (?,?,?,NULL,?)',
          idGen(), id, today, input.weekday_mask,
        );
      }
      await this.upsertReminder('habit', id, reminder);
    });
    return id;
  }
  /** Toggles a check-in. Future dates are rejected. Returns the new checked state. */
  async toggleCheckin(habitId: string, date: string, today: string = todayLocal()): Promise<boolean> {
    if (date > today) throw new Error('Cannot check in for a future date.');
    const existing = await this.db.getFirstAsync<HabitCheckin>('SELECT * FROM habit_checkins WHERE habit_id=? AND local_date=?', habitId, date);
    if (existing) {
      await this.db.runAsync('DELETE FROM habit_checkins WHERE habit_id=? AND local_date=?', habitId, date);
      return false;
    }
    await this.db.runAsync('INSERT OR IGNORE INTO habit_checkins (habit_id,local_date,checked_at) VALUES (?,?,?)', habitId, date, nowIso());
    return true;
  }
  async setArchived(habitId: string, archived: boolean, today: string = todayLocal()) {
    await this.db.runAsync(
      'UPDATE habits SET archived_at=?, archived_on=?, updated_at=? WHERE id=?',
      archived ? nowIso() : null, archived ? today : null, nowIso(), habitId,
    );
  }
  async deleteHabit(id: string) {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync("DELETE FROM reminders WHERE activity_type='habit' AND activity_id=?", id);
      await this.db.runAsync('DELETE FROM habits WHERE id=?', id);
    });
  }

  // ---------- Events ----------
  listEvents() {
    return this.db.getAllAsync<EventItem>('SELECT * FROM events ORDER BY event_date, start_time');
  }
  getEvent(id: string) {
    return this.db.getFirstAsync<EventItem>('SELECT * FROM events WHERE id = ?', id);
  }
  async saveEvent(
    input: { id?: string; title: string; notes?: string | null; event_date: string; start_time: string; end_time: string },
    reminder: ReminderInput,
  ): Promise<string> {
    const id = input.id ?? idGen();
    const ts = nowIso();
    await this.db.withTransactionAsync(async () => {
      if (input.id) {
        await this.db.runAsync(
          'UPDATE events SET title=?, notes=?, event_date=?, start_time=?, end_time=?, updated_at=? WHERE id=?',
          input.title.trim(), clean(input.notes), input.event_date, input.start_time, input.end_time, ts, id,
        );
      } else {
        await this.db.runAsync(
          'INSERT INTO events (id,title,notes,event_date,start_time,end_time,cancelled_at,created_at,updated_at) VALUES (?,?,?,?,?,?,NULL,?,?)',
          id, input.title.trim(), clean(input.notes), input.event_date, input.start_time, input.end_time, ts, ts,
        );
      }
      await this.upsertReminder('event', id, reminder);
    });
    return id;
  }
  async setEventCancelled(id: string, cancelled: boolean) {
    await this.db.runAsync('UPDATE events SET cancelled_at=?, updated_at=? WHERE id=?', cancelled ? nowIso() : null, nowIso(), id);
  }
  async deleteEvent(id: string) {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync("DELETE FROM reminders WHERE activity_type='event' AND activity_id=?", id);
      await this.db.runAsync('DELETE FROM events WHERE id=?', id);
    });
  }

  // ---------- Reminders ----------
  async upsertReminder(type: ActivityType, activityId: string, r: ReminderInput) {
    const existing = await this.getReminder(type, activityId);
    const mode: ReminderDeliveryMode = r.delivery_mode === 'alarm' ? 'alarm' : 'notification';
    if (!r.enabled) {
      if (existing) await this.db.runAsync("UPDATE reminders SET enabled=0, status='disabled', delivery_mode=? WHERE id=?", mode, existing.id);
      return;
    }
    if (existing) {
      await this.db.runAsync(
        "UPDATE reminders SET enabled=1, offset_minutes=?, local_time=?, delivery_mode=?, status='pending' WHERE id=?",
        r.offset_minutes ?? null, r.local_time ?? null, mode, existing.id,
      );
    } else {
      await this.db.runAsync(
        "INSERT INTO reminders (id,activity_type,activity_id,offset_minutes,local_time,enabled,status,delivery_mode) VALUES (?,?,?,?,?,1,'pending',?)",
        idGen(), type, activityId, r.offset_minutes ?? null, r.local_time ?? null, mode,
      );
    }
  }
  getReminder(type: ActivityType, activityId: string) {
    return this.db.getFirstAsync<Reminder>('SELECT * FROM reminders WHERE activity_type=? AND activity_id=?', type, activityId);
  }
  listReminders() {
    return this.db.getAllAsync<Reminder>('SELECT * FROM reminders');
  }
  setReminderStatus(id: string, status: ReminderStatus) {
    return this.db.runAsync('UPDATE reminders SET status=? WHERE id=?', status, id);
  }
  listInstances() {
    return this.db.getAllAsync<NotificationInstance>('SELECT * FROM notification_instances');
  }
  async putInstance(i: Omit<NotificationInstance, 'id'>) {
    await this.db.runAsync(
      `INSERT INTO notification_instances (id,reminder_id,occurrence_key,platform_id,trigger_at,status) VALUES (?,?,?,?,?,?)
       ON CONFLICT(occurrence_key) DO UPDATE SET reminder_id=excluded.reminder_id, platform_id=excluded.platform_id, trigger_at=excluded.trigger_at, status=excluded.status`,
      idGen(), i.reminder_id, i.occurrence_key, i.platform_id, i.trigger_at, i.status,
    );
  }
  deleteInstance(key: string) {
    return this.db.runAsync('DELETE FROM notification_instances WHERE occurrence_key=?', key);
  }

  // ---------- Preferences ----------
  async getPref(key: string): Promise<string | null> {
    const r = await this.db.getFirstAsync<{ value: string }>('SELECT value FROM preferences WHERE key=?', key);
    return r?.value ?? null;
  }
  setPref(key: string, value: string) {
    return this.db.runAsync('INSERT INTO preferences (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value);
  }

  /** Resolve which table owns an id. */
  async findActivityType(id: string): Promise<ActivityType | null> {
    if (await this.getTask(id)) return 'task';
    if (await this.getHabit(id)) return 'habit';
    if (await this.getEvent(id)) return 'event';
    return null;
  }
}
