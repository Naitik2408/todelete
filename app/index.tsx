import { Redirect } from 'expo-router';
import { useApp } from '../src/app-state';

export default function Index() {
  const { onboarded } = useApp();
  return <Redirect href={onboarded ? '/today' : '/onboarding'} />;
}
