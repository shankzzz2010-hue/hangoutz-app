const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

/**
 * Loaded only when a DSN is set. The bundler fills in EXPO_PUBLIC_* values and drops the unused
 * branch, so a build without a DSN does not make everyone download the library (about 1 MB).
 */
const Sentry = process.env.EXPO_PUBLIC_SENTRY_DSN
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- must be conditional
    (require('@sentry/react-native') as typeof import('@sentry/react-native'))
  : null;

/**
 * Crash and error reporting (Sentry free tier). Off unless EXPO_PUBLIC_SENTRY_DSN is set.
 * PDPA: no default PII, no IP, no breadcrumbs of typed text, no performance tracing (also
 * keeps us inside the free quota).
 */
export function initSentry(): void {
  if (!Sentry || !dsn || typeof window === 'undefined') return; // not configured, or web server render
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    enableAutoSessionTracking: true,
    environment: __DEV__ ? 'development' : 'production',
    beforeSend(event) {
      if (event.user) event.user = { id: event.user.id };
      delete event.request?.cookies;
      return event;
    },
  });
}

export const captureError = (e: unknown): void => {
  Sentry?.captureException(e);
};
