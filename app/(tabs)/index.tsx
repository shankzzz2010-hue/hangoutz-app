import { Redirect } from 'expo-router';

/** The app opens on Home: friends, shared interests and plans first (ADR-051). */
export default function Index() {
  return <Redirect href="/home" />;
}
