import type { Repo } from '../../db/repo';
import { todayLocal } from '../../domain/dates';
import { planReminders } from './plan';

export type PermissionState = 'granted' | 'denied' | 'undetermined';

/** OS notification boundary. The Expo implementation lives in expoAdapter.ts; tests use a fake. */
export interface NotificationAdapter {
  getPermission(): Promise<PermissionState>;
  listScheduledIds(): Promise<string[]>;
  schedule(n: { id: string; at: Date; title: string; body: string; activityId: string; mode: 'notification' | 'alarm' }): Promise<string>;
  cancel(id: string): Promise<void>;
}

export interface ReconcileResult {
  permission: PermissionState;
  scheduled: number;
  cancelled: number;
  failed: number;
}

let chain: Promise<unknown> = Promise.resolve();

/** Serialised wrapper so overlapping triggers (save + foreground) never race and duplicate. */
export function reconcile(repo: Repo, adapter: NotificationAdapter, now: Date = new Date()): Promise<ReconcileResult> {
  const run = chain.then(() => reconcileNow(repo, adapter, now));
  chain = run.catch(() => undefined);
  return run;
}

/** Brings OS-scheduled notifications in line with the database. Idempotent. */
export async function reconcileNow(repo: Repo, adapter: NotificationAdapter, now: Date = new Date()): Promise<ReconcileResult> {
  const [reminders, tasks, habits, schedules, checkins, events] = await Promise.all([
    repo.listReminders(), repo.listTasks(), repo.listHabits(), repo.listSchedules(), repo.listCheckins(), repo.listEvents(),
  ]);
  const { desired, status } = planReminders({ reminders, tasks, habits, schedules, checkins, events }, now, todayLocal(now));
  const permission = await adapter.getPermission();
  const result: ReconcileResult = { permission, scheduled: 0, cancelled: 0, failed: 0 };

  const osIds = new Set(await adapter.listScheduledIds());
  const instances = new Map((await repo.listInstances()).map((i) => [i.occurrence_key, i]));
  const wanted = permission === 'granted' ? new Map(desired.map((d) => [d.key, d])) : new Map();

  // Cancel anything no longer desired (OS side and our records).
  for (const id of osIds) {
    if (!wanted.has(id) && !id.startsWith('test:')) {
      await adapter.cancel(id).catch(() => undefined);
      result.cancelled++;
    }
  }
  for (const key of instances.keys()) if (!wanted.has(key)) await repo.deleteInstance(key);

  const failedReminders = new Set<string>();
  for (const d of wanted.values()) {
    const inst = instances.get(d.key);
    if (inst && osIds.has(d.key) && inst.trigger_at === d.triggerAt.toISOString()) {
      result.scheduled++;
      continue;
    }
    try {
      const platformId = await adapter.schedule({ id: d.key, at: d.triggerAt, title: d.title, body: d.body, activityId: d.activityId, mode: d.mode });
      await repo.putInstance({ reminder_id: d.reminderId, occurrence_key: d.key, platform_id: platformId, trigger_at: d.triggerAt.toISOString(), status: 'scheduled' });
      result.scheduled++;
    } catch {
      failedReminders.add(d.reminderId);
      result.failed++;
    }
  }

  for (const r of reminders) {
    let s = status.get(r.id) ?? 'inactive';
    if (failedReminders.has(r.id)) s = 'failed';
    else if (s === 'scheduled' && permission !== 'granted') s = 'permission_blocked';
    if (s !== r.status) await repo.setReminderStatus(r.id, s);
  }
  return result;
}
