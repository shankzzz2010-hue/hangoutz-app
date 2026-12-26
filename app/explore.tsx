import { Redirect } from 'expo-router';

/** Old address from before the four tabs (ADR-045): Discover and Explore are now Ideas. */
export default function OldTab() {
  return <Redirect href="/ideas" />;
}
