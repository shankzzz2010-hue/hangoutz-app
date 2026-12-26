import { Redirect } from 'expo-router';

import { DesignShowcase } from '@/features/design/DesignShowcase';
import { showDesignRoute } from '@/lib/flags';

/** Hidden dev route: storybook-lite page with every component (spec section 6). */
export default function DesignRoute() {
  if (!showDesignRoute) return <Redirect href="/" />;
  return <DesignShowcase />;
}
