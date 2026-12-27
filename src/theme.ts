import { Platform } from 'react-native';

export const colors = {
  bg: '#F5F2EC',
  surface: '#FFFDF9',
  surfaceAlt: '#EDE8DF',
  ink: '#1D1B18',
  inkSoft: '#5C574F',
  inkFaint: '#8A847A',
  line: '#DDD6CA',
  accent: '#2E5A4C',
  accentSoft: '#DCE7E1',
  task: '#2E5A4C',
  habit: '#B4572E',
  habitSoft: '#F3E0D5',
  event: '#3F5487',
  eventSoft: '#DFE4F1',
  danger: '#A63A2B',
  dangerSoft: '#F5DED9',
  warn: '#8A6411',
  warnSoft: '#F4E8C8',
  white: '#FFFFFF',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

/** Expressive serif display face (system Noto Serif on Android) paired with system sans for body. */
export const fonts = {
  display: Platform.select({ android: 'serif', ios: 'Georgia', default: 'serif' }),
  body: undefined as string | undefined,
};

export const typeColor = { task: colors.task, habit: colors.habit, event: colors.event } as const;
export const typeSoft = { task: colors.accentSoft, habit: colors.habitSoft, event: colors.eventSoft } as const;
export const typeLabel = { task: 'Task', habit: 'Habit', event: 'Event' } as const;
