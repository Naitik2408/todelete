/** Local calendar date helpers. Dates are 'YYYY-MM-DD' strings, times 'HH:mm'. */

const pad = (n: number) => String(n).padStart(2, '0');

export function toLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayLocal(now: Date = new Date()): string {
  return toLocalDate(now);
}

export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseLocalDate(s);
  d.setDate(d.getDate() + n);
  return toLocalDate(d);
}

export function weekday(s: string): number {
  return parseLocalDate(s).getDay();
}

export function isValidDate(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toLocalDate(parseLocalDate(s)) === s;
}

export function isValidTime(s: string | null | undefined): s is string {
  if (!s || !/^\d{2}:\d{2}$/.test(s)) return false;
  const [h, m] = s.split(':').map(Number);
  return h >= 0 && h < 24 && m >= 0 && m < 60;
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function toTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Combine local date + time into a Date (local timezone). */
export function combine(date: string, time: string): Date {
  const d = parseLocalDate(date);
  const [h, m] = time.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Start of week containing date; weekStart 0 = Sunday, 1 = Monday. */
export function startOfWeek(s: string, weekStart: number): string {
  const diff = (weekday(s) - weekStart + 7) % 7;
  return addDays(s, -diff);
}

export function startOfMonth(s: string): string {
  return s.slice(0, 8) + '01';
}

export function endOfMonth(s: string): string {
  const d = parseLocalDate(startOfMonth(s));
  d.setMonth(d.getMonth() + 1, 0);
  return toLocalDate(d);
}

export function addMonths(s: string, n: number): string {
  const d = parseLocalDate(startOfMonth(s));
  d.setMonth(d.getMonth() + n);
  return toLocalDate(d);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function monthLabel(s: string): string {
  const d = parseLocalDate(s);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDate(s: string, today: string = todayLocal()): string {
  if (s === today) return 'Today';
  if (s === addDays(today, 1)) return 'Tomorrow';
  if (s === addDays(today, -1)) return 'Yesterday';
  const d = parseLocalDate(s);
  const base = `${WEEKDAYS_SHORT[d.getDay()]}, ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
  return d.getFullYear() === parseLocalDate(today).getFullYear() ? base : `${base}, ${d.getFullYear()}`;
}

export function formatLongDate(s: string): string {
  const d = parseLocalDate(s);
  return `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function formatTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${pad(m)} ${suffix}`;
}

/** Weekday mask: bit i set means weekday i (0 = Sunday) is scheduled. */
export const ALL_DAYS_MASK = 0b1111111;

export function maskHas(mask: number, wd: number): boolean {
  return (mask & (1 << wd)) !== 0;
}

export function maskToggle(mask: number, wd: number): number {
  return mask ^ (1 << wd);
}

export function describeMask(mask: number): string {
  if (mask === ALL_DAYS_MASK) return 'Every day';
  if (mask === 0b0111110) return 'Weekdays';
  if (mask === 0b1000001) return 'Weekends';
  return WEEKDAYS_SHORT.filter((_, i) => maskHas(mask, i)).join(', ');
}
