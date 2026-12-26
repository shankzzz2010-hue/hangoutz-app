// Minimal Sentry reporter for edge functions: one fetch to Sentry's envelope endpoint, no
// SDK dependency. Off unless the SENTRY_DSN secret is set (`supabase secrets set SENTRY_DSN=...`).
// PDPA: sends the error, function name and stack only; never the request body, IP or user.

const dsn = Deno.env.get('SENTRY_DSN');

function endpoint(raw: string): { url: string; key: string } | null {
  try {
    const u = new URL(raw);
    const project = u.pathname.replace(/^\//, '');
    if (!u.username || !project) return null;
    return { url: `${u.protocol}//${u.host}/api/${project}/envelope/`, key: u.username };
  } catch {
    return null;
  }
}

export async function reportError(error: unknown, fn: string): Promise<void> {
  const target = dsn ? endpoint(dsn) : null;
  if (!target) return;
  const err = error instanceof Error ? error : new Error(String(error));
  const eventId = crypto.randomUUID().replaceAll('-', '');
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    environment: 'production',
    tags: { function: fn },
    exception: { values: [{ type: err.name, value: err.message, stacktrace: undefined }] },
    extra: { stack: err.stack?.slice(0, 4000) },
  };
  const body = [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n');
  try {
    await fetch(target.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${target.key}, sentry_client=kaki-edge/1.0`,
      },
      body,
    });
  } catch {
    // Reporting must never break the response.
  }
}
