/**
 * The /_design showcase is a dev tool. It is reachable in development builds, and in a
 * production web export only when EXPO_PUBLIC_SHOW_DESIGN=1 (e.g. a design-review preview).
 */
export const showDesignRoute: boolean = __DEV__ || process.env.EXPO_PUBLIC_SHOW_DESIGN === '1';
