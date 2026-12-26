import { Redirect } from 'expo-router';

/** Old links to the interests page: it is the welcome picker, opened to edit. */
export default function InterestsSettings() {
  return <Redirect href="/onboarding/interests?edit=1" />;
}
