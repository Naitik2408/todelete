import { useLocalSearchParams } from 'expo-router';
import { ActivityForm } from '../../src/components/ActivityForm';
import type { ActivityType } from '../../src/domain/model';
import { isValidDate } from '../../src/domain/dates';

export default function NewActivity() {
  const { type, date } = useLocalSearchParams<{ type?: string; date?: string }>();
  const t: ActivityType = type === 'habit' || type === 'event' ? type : 'task';
  return <ActivityForm initialType={t} initialDate={isValidDate(date) ? date : undefined} />;
}
