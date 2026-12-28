/** Minimal async SQLite surface (matches expo-sqlite's SQLiteDatabase) so repositories can be tested in Node. */
export type SQLValue = string | number | null;

export interface Db {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: SQLValue[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: SQLValue[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: SQLValue[]): Promise<T | null>;
  withTransactionAsync(fn: () => Promise<void>): Promise<void>;
}

export interface Migration {
  version: number;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
CREATE TABLE tasks (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  notes TEXT,
  due_date TEXT,
  due_time TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_tasks_due_date ON tasks(due_date);
CREATE TABLE habits (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  notes TEXT,
  archived_at TEXT,
  archived_on TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE habit_schedules (
  id TEXT PRIMARY KEY NOT NULL,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  weekday_mask INTEGER NOT NULL CHECK (weekday_mask BETWEEN 1 AND 127)
);
CREATE INDEX idx_habit_schedules_range ON habit_schedules(habit_id, effective_from, effective_to);
CREATE TABLE habit_checkins (
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  PRIMARY KEY (habit_id, local_date)
);
CREATE TABLE events (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  notes TEXT,
  event_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  cancelled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_events_date ON events(event_date);
CREATE TABLE reminders (
  id TEXT PRIMARY KEY NOT NULL,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('task','habit','event')),
  activity_id TEXT NOT NULL,
  offset_minutes INTEGER,
  local_time TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',
  UNIQUE (activity_type, activity_id)
);
CREATE INDEX idx_reminders_activity ON reminders(activity_type, activity_id);
CREATE TABLE notification_instances (
  id TEXT PRIMARY KEY NOT NULL,
  reminder_id TEXT NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
  occurrence_key TEXT NOT NULL UNIQUE,
  platform_id TEXT,
  trigger_at TEXT NOT NULL,
  status TEXT NOT NULL
);
CREATE TABLE preferences (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`,
  },
  {
    version: 2,
    sql: `ALTER TABLE reminders ADD COLUMN delivery_mode TEXT NOT NULL DEFAULT 'notification' CHECK (delivery_mode IN ('notification','alarm'));`,
  },
];

/** Applies pending migrations, each in its own transaction. Never drops or resets data on failure; errors propagate. */
export async function migrate(db: Db, migrations: Migration[] = MIGRATIONS): Promise<number> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL);');
  const row = await db.getFirstAsync<{ v: number | null }>('SELECT MAX(version) AS v FROM schema_migrations');
  const current = row?.v ?? 0;
  for (const m of migrations.filter((x) => x.version > current).sort((a, b) => a.version - b.version)) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(m.sql);
      await db.runAsync('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', m.version, new Date().toISOString());
    });
  }
  const after = await db.getFirstAsync<{ v: number | null }>('SELECT MAX(version) AS v FROM schema_migrations');
  return after?.v ?? 0;
}
