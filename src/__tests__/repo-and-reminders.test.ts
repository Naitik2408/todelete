// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => { run: (...p: SQLValue[]) => unknown; all: (...p: SQLValue[]) => unknown[]; get: (...p: SQLValue[]) => unknown };
  };
};
import { migrate, type Db, type SQLValue } from '../db/schema';
import { Repo } from '../db/repo';
import { ALL_DAYS_MASK } from '../domain/dates';
import { reconcileNow, type NotificationAdapter, type PermissionState } from '../features/reminders/reconcile';

function makeMemoryDb(): Db {
  const raw = new DatabaseSync(':memory:');
  return {
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async runAsync(sql: string, ...params: SQLValue[]) {
      return raw.prepare(sql).run(...params);
    },
    async getAllAsync<T>(sql: string, ...params: SQLValue[]) {
      return raw.prepare(sql).all(...params) as T[];
    },
    async getFirstAsync<T>(sql: string, ...params: SQLValue[]) {
      return (raw.prepare(sql).get(...params) as T | undefined) ?? null;
    },
    async withTransactionAsync(fn: () => Promise<void>) {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

class FakeAdapter implements NotificationAdapter {
  permission: PermissionState = 'granted';
  scheduled = new Map<string, { at: Date; title: string; mode: 'notification' | 'alarm' }>();
  scheduleCalls = 0;
  failNext = false;

  async getPermission() {
    return this.permission;
  }
  async listScheduledIds() {
    return [...this.scheduled.keys()];
  }
  async schedule(n: { id: string; at: Date; title: string; body: string; activityId: string; mode: 'notification' | 'alarm' }) {
    this.scheduleCalls++;
    if (this.failNext) throw new Error('OS scheduling failed');
    this.scheduled.set(n.id, { at: n.at, title: n.title, mode: n.mode });
    return `os:${n.id}`;
  }
  async cancel(id: string) {
    this.scheduled.delete(id);
  }
}

describe('SQLite migrations, CRUD & reminder reconciliation', () => {
  test('migrations are idempotent and roll back on failure', async () => {
    const db = makeMemoryDb();
    expect(await migrate(db)).toBe(2);
    expect(await migrate(db)).toBe(2);
    await expect(migrate(db, [{ version: 3, sql: 'CREATE TABLE ok(x INT); INVALID SQL;' }])).rejects.toThrow();
    const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name='ok'");
    expect(tables).toHaveLength(0);
  });

  test('task, habit, event lifecycle and reminder reconciliation without duplicates', async () => {
    const db = makeMemoryDb();
    await migrate(db);
    const repo = new Repo(db);
    const adapter = new FakeAdapter();
    const now = new Date(2026, 4, 10, 8, 0, 0);

    // Task with standard notification reminder (default)
    const tid = await repo.saveTask({ title: 'Submit form', due_date: '2026-05-10', due_time: '10:00' }, { enabled: true, offset_minutes: 15 });
    const r1 = await reconcileNow(repo, adapter, now);
    expect(r1).toEqual({ permission: 'granted', scheduled: 1, cancelled: 0, failed: 0 });
    expect(adapter.scheduleCalls).toBe(1);
    expect([...adapter.scheduled.values()][0].mode).toBe('notification');

    // Second reconcile is a no-op (no duplicates)
    await reconcileNow(repo, adapter, now);
    expect(adapter.scheduleCalls).toBe(1);

    // Switching task reminder to full-screen alarm cancels old notification and schedules alarm
    await repo.saveTask({ id: tid, title: 'Submit form', due_date: '2026-05-10', due_time: '10:00' }, { enabled: true, offset_minutes: 15, delivery_mode: 'alarm' });
    const rAlarm = await reconcileNow(repo, adapter, now);
    expect(rAlarm).toEqual({ permission: 'granted', scheduled: 1, cancelled: 1, failed: 0 });
    expect([...adapter.scheduled.values()][0].mode).toBe('alarm');

    // Completing task cancels pending alarm
    await repo.setTaskCompleted(tid, true);
    const r2 = await reconcileNow(repo, adapter, now);
    expect(r2.cancelled).toBe(1);
    expect(adapter.scheduled.size).toBe(0);

    // Habit schedule versioning & check-in suppression
    const hid = await repo.saveHabit({ title: 'Stretch', weekday_mask: ALL_DAYS_MASK }, { enabled: true, local_time: '09:00', delivery_mode: 'alarm' }, '2026-05-01');
    await repo.saveHabit({ id: hid, title: 'Stretch', weekday_mask: 0b0111110 }, { enabled: true, local_time: '09:00', delivery_mode: 'alarm' }, '2026-05-10');
    expect(await repo.listSchedules(hid)).toHaveLength(2);
    await expect(repo.toggleCheckin(hid, '2026-05-11', '2026-05-10')).rejects.toThrow();
    expect(await repo.toggleCheckin(hid, '2026-05-10', '2026-05-10')).toBe(true);

    // Permission denied marks reminder permission_blocked
    adapter.permission = 'denied';
    await reconcileNow(repo, adapter, now);
    expect((await repo.getReminder('habit', hid))?.status).toBe('permission_blocked');

    // Scheduling failure marks reminder failed
    adapter.permission = 'granted';
    adapter.failNext = true;
    const rFail = await reconcileNow(repo, adapter, now);
    expect(rFail.failed).toBeGreaterThan(0);
    expect((await repo.getReminder('habit', hid))?.status).toBe('failed');
  });
});
