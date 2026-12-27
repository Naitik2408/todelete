import { ALL_DAYS_MASK, addDays, describeMask, isValidDate, isValidTime, startOfWeek } from '../domain/dates';
import { bestStreak, habitConsistency, habitStreak, isScheduled, planScheduleChange, taskCompletion, type Habit, type HabitSchedule, type Task } from '../domain/model';
import { validateEvent, validateHabit, validateTask } from '../domain/validation';
import { index, dayAgenda } from '../features/agenda';
import { dailyReview, periodStats } from '../features/progress';

const mkHabit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', title: 'Read', notes: null, archived_at: null, archived_on: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...over,
});

const mkTask = (over: Partial<Task> = {}): Task => ({
  id: 't1', title: 'Pay rent', notes: null, due_date: '2026-05-10', due_time: null, completed_at: null, created_at: '2026-05-01T00:00:00Z', updated_at: '2026-05-01T00:00:00Z', ...over,
});

describe('dates', () => {
  test('validates dates and times', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidTime('09:30')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
  });

  test('startOfWeek respects Monday and Sunday', () => {
    // 2026-05-10 is Sunday
    expect(startOfWeek('2026-05-10', 1)).toBe('2026-05-04');
    expect(startOfWeek('2026-05-10', 0)).toBe('2026-05-10');
    expect(describeMask(ALL_DAYS_MASK)).toBe('Every day');
  });
});

describe('validation', () => {
  const now = new Date(2026, 4, 10, 10, 0, 0);

  test('task rules: time requires date, reminder requires future date+time', () => {
    expect(validateTask({ title: '  ', notes: '', due_date: null, due_time: '09:00', reminder: { enabled: true, offset_minutes: 0 } }, now)).toEqual({
      title: expect.any(String),
      due_time: expect.any(String),
      reminder: expect.any(String),
    });
    expect(validateTask({ title: 'Call', notes: '', due_date: '2026-05-10', due_time: '09:00', reminder: { enabled: true, offset_minutes: 0 } }, now).reminder).toBeTruthy();
    expect(validateTask({ title: 'Call', notes: '', due_date: '2026-05-10', due_time: '11:00', reminder: { enabled: true, offset_minutes: 15 } }, now)).toEqual({});
  });

  test('habit rules: nonblank title, at least one weekday, reminder time required when enabled', () => {
    expect(validateHabit({ title: '', notes: '', weekday_mask: 0, reminder: { enabled: true, local_time: null } })).toEqual({
      title: expect.any(String),
      weekday_mask: expect.any(String),
      reminder: expect.any(String),
    });
    expect(validateHabit({ title: 'Walk', notes: '', weekday_mask: 0b0111110, reminder: { enabled: true, local_time: '08:00' } })).toEqual({});
  });

  test('event rules: end after start', () => {
    expect(validateEvent({ title: 'Meet', notes: '', event_date: '2026-05-10', start_time: '14:00', end_time: '14:00', reminder: { enabled: false, offset_minutes: 0 } }, now).end_time).toBeTruthy();
    expect(validateEvent({ title: 'Meet', notes: '', event_date: '2026-05-10', start_time: '14:00', end_time: '15:00', reminder: { enabled: false, offset_minutes: 0 } }, now)).toEqual({});
  });
});

describe('habit schedules, consistency & streaks', () => {
  test('historical schedule versions and prospective change planning', () => {
    const h = mkHabit();
    const s1: HabitSchedule = { id: 's1', habit_id: 'h1', effective_from: '2026-05-01', effective_to: '2026-05-08', weekday_mask: ALL_DAYS_MASK };
    // Mon/Wed/Fri = bits 1,3,5
    const s2: HabitSchedule = { id: 's2', habit_id: 'h1', effective_from: '2026-05-08', effective_to: null, weekday_mask: (1 << 1) | (1 << 3) | (1 << 5) };
    // 2026-05-07 is Thu (scheduled under s1), 2026-05-09 is Sat (not scheduled under s2)
    expect(isScheduled(h, [s1, s2], '2026-05-07')).toBe(true);
    expect(isScheduled(h, [s1, s2], '2026-05-09')).toBe(false);
    expect(planScheduleChange(s2, ALL_DAYS_MASK, '2026-05-10')).toEqual({
      close: { id: 's2', effective_to: '2026-05-10' },
      insert: { effective_from: '2026-05-10', weekday_mask: ALL_DAYS_MASK },
    });
    expect(planScheduleChange(s2, ALL_DAYS_MASK, '2026-05-08')).toEqual({ update: { id: 's2', weekday_mask: ALL_DAYS_MASK } });
  });

  test('streak ignores unscheduled days and does not break on unchecked today', () => {
    const h = mkHabit();
    // Mon/Wed/Fri
    const s: HabitSchedule = { id: 's1', habit_id: 'h1', effective_from: '2026-05-01', effective_to: null, weekday_mask: (1 << 1) | (1 << 3) | (1 << 5) };
    // 2026-05-04 Mon, 06 Wed, 08 Fri, 11 Mon (today, unchecked)
    const ck = new Set(['2026-05-04', '2026-05-06', '2026-05-08']);
    expect(habitStreak(h, [s], ck, '2026-05-11')).toBe(3);
    expect(bestStreak(h, [s], ck, '2026-05-11')).toBe(3);
    // Consistency through today excludes unchecked today
    expect(habitConsistency(h, [s], ck, '2026-05-04', '2026-05-11', '2026-05-11')).toEqual({ done: 3, total: 3, rate: 1 });
  });

  test('zero denominators return null rate and events never count', () => {
    expect(taskCompletion([mkTask({ due_date: null })], '2026-05-01', '2026-05-31')).toEqual({ done: 0, total: 0, rate: null });
    const all = index({
      tasks: [mkTask({ id: 't1', due_date: '2026-05-10', completed_at: '2026-05-10T12:00:00Z' })],
      habits: [],
      schedules: [],
      checkins: [],
      events: [{ id: 'e1', title: 'Dentist', notes: null, event_date: '2026-05-10', start_time: '09:00', end_time: '10:00', cancelled_at: null, created_at: '2026-05-01T00:00:00Z', updated_at: '2026-05-01T00:00:00Z' }],
      reminders: [],
    });
    const agenda = dayAgenda(all, '2026-05-10', '2026-05-10');
    expect(agenda.events).toHaveLength(1);
    expect(agenda.summary).toEqual({ done: 1, total: 1 });
    const stats = periodStats(all, '2026-05-10', '2026-05-10', '2026-05-10');
    expect(stats.tasks).toEqual({ done: 1, total: 1, rate: 1 });
    expect(stats.habits).toEqual({ done: 0, total: 0, rate: null });
    expect(dailyReview(all, addDays('2026-05-10', 1), '2026-05-10').tasks.rate).toBeNull();
  });
});
