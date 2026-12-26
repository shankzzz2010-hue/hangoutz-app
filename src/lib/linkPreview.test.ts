import { onRequestGet as listing } from '../../functions/listing/[id]';
import { onRequestGet as plan } from '../../functions/p/[code]';
import { onRequestGet as place } from '../../functions/place/[id]';

const ID = '11111111-2222-3333-4444-555555555555';
const HTML =
  '<html><head><title>Hangoutz</title><script>app()</script></head><body>app</body></html>';

function ask(path: string, params: Record<string, string>) {
  return {
    request: new Request(`https://hangoutz.test${path}?utm=x`),
    params,
    env: {
      ASSETS: {
        fetch: async (u: Request | URL | string) =>
          String(u).endsWith('.json')
            ? new Response(JSON.stringify({ url: 'https://db.test', key: 'public' }), {
                headers: { 'content-type': 'application/json' },
              })
            : new Response(HTML, { headers: { 'content-security-policy': 'x' } }),
      },
    },
  };
}
const answers = (body: unknown, ok = true) =>
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));
afterEach(() => jest.restoreAllMocks());

describe('link previews', () => {
  it('describes a place, with its own photo, and keeps the app and its headers', async () => {
    answers([{ name: 'Tea & "Co" <b>', description: 'Quiet.', area: 'Bugis', photo_path: 'a.jpg', photo_representative: false }]); // prettier-ignore
    const r = await place(ask(`/place/${ID}`, { id: ID }));
    const html = await r.text();
    expect(html).toContain('property="og:title" content="Tea &#38; &#34;Co&#34; &#60;b&#62;"');
    expect(html).toContain('https://db.test/storage/v1/object/public/place-photos/a.jpg');
    expect(html).toContain(`property="og:url" content="https://hangoutz.test/place/${ID}"`);
    expect(html).toContain('content="Bugis. Quiet."');
    expect(html).toContain('<script>app()</script>');
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(r.headers.get('content-security-policy')).toBe('x');
  });

  it('says until when, for something that has begun', async () => {
    const row = { title: 'Lights', description: 'Bright.', location_name: 'Orchard Road', image_path: null, image_representative: false }; // prettier-ignore
    answers([{ ...row, starts_at: '2020-01-01T00:00:00+08:00', ends_at: '2099-01-03T00:00:00+08:00' }]); // prettier-ignore
    const html = await (await listing(ask(`/listing/${ID}`, { id: ID }))).text();
    expect(html).toContain('Until Sat 3 Jan, Orchard Road. Bright.');
  });

  it('never shows a photo of somewhere similar as if it were this place', async () => {
    answers([{ name: 'Park', description: 'Green.', area: null, photo_path: 'a.jpg', photo_representative: true }]); // prettier-ignore
    const html = await (await place(ask(`/place/${ID}`, { id: ID }))).text();
    expect(html).not.toContain('a.jpg');
    expect(html).toContain('og-link.png');
  });

  it('gives the ordinary page when a visitor may not see it, or anything fails', async () => {
    answers([]);
    expect(await (await listing(ask(`/listing/${ID}`, { id: ID }))).text()).toBe(HTML);
    answers({}, false);
    expect(await (await listing(ask(`/listing/${ID}`, { id: ID }))).text()).toBe(HTML);
  });

  it('asks the database nothing for an address that is not an id', async () => {
    const asked = answers([]);
    expect(await (await place(ask('/place/x', { id: 'x&select=*' }))).text()).toBe(HTML);
    expect(asked).not.toHaveBeenCalled();
  });

  it('says nothing about a plan: not where, when or who', async () => {
    const asked = answers([{ title: 'Dinner at Mei’s' }]);
    const html = await (await plan(ask('/p/abc', { code: 'abc' }))).text();
    expect(html).toContain('invited to a plan');
    expect(asked).not.toHaveBeenCalled();
  });
});
