import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * The first plan builder lived here (ADR-055). It only knew Hangoutz's own list of places, so it is
 * gone: every way in now opens "Let's plan your day", which searches Google Maps (ADR-062). The address
 * stays for old links.
 */
export default function OldPlanBuilder() {
  const { idea } = useLocalSearchParams<{ idea?: string }>();
  return <Redirect href={{ pathname: '/plan/ai', params: idea ? { idea } : {} }} />;
}
