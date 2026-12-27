import { Alert } from 'react-native';
import { useApp } from '../app-state';
import { useSnack } from '../components/ui';
import { todayLocal } from '../domain/dates';
import type { Task } from '../domain/model';

/** Shared list actions with undo feedback. */
export function useActions() {
  const { repo, changed } = useApp();
  const snack = useSnack();

  const fail = (e: unknown) => Alert.alert('Could not save', e instanceof Error ? e.message : String(e));

  return {
    async toggleTask(t: Task) {
      try {
        const next = !t.completed_at;
        await repo.setTaskCompleted(t.id, next);
        await changed();
        snack({
          message: next ? 'Task completed' : 'Task reopened',
          action: {
            label: 'Undo',
            onPress: async () => {
              await repo.setTaskCompleted(t.id, !next);
              await changed();
            },
          },
        });
      } catch (e) {
        fail(e);
      }
    },
    async toggleCheckin(habitId: string, date: string) {
      try {
        if (date > todayLocal()) {
          Alert.alert('Not yet', 'You can only check in for today or past days.');
          return;
        }
        const now = await repo.toggleCheckin(habitId, date);
        await changed();
        snack({
          message: now ? 'Checked in' : 'Check-in removed',
          action: {
            label: 'Undo',
            onPress: async () => {
              await repo.toggleCheckin(habitId, date);
              await changed();
            },
          },
        });
      } catch (e) {
        fail(e);
      }
    },
  };
}
