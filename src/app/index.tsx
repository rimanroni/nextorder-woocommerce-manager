import { Redirect } from 'expo-router';
import { useApp } from '@/context/AppContext';

export default function Index() {
  const { activeStore } = useApp();
  return <Redirect href={activeStore ? '/(tabs)' : '/connect'} />;
}
