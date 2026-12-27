import { useLocalSearchParams } from 'expo-router';
import { ActivityForm } from '../../../src/components/ActivityForm';

export default function EditActivity() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ActivityForm id={id} />;
}
