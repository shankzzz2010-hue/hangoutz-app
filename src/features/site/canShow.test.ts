import { allowsFraming, publicSite } from '../../../functions/api/can-show';

const us = 'https://hangoutz.pages.dev';
const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null }) as unknown as Headers; // prettier-ignore

test('a site is shown only when its own headers allow it', () => {
  expect(allowsFraming(h({}), us)).toBe(true);
  expect(allowsFraming(h({ 'x-frame-options': 'SAMEORIGIN' }), us)).toBe(false);
  expect(allowsFraming(h({ 'content-security-policy': "default-src *; frame-ancestors 'self'" }), us)).toBe(false); // prettier-ignore
  expect(allowsFraming(h({ 'content-security-policy': "frame-ancestors 'none'" }), us)).toBe(false);
  expect(allowsFraming(h({ 'content-security-policy': 'frame-ancestors *', 'x-frame-options': 'DENY' }), us)).toBe(true); // prettier-ignore
  expect(allowsFraming(h({ 'content-security-policy': 'default-src https:' }), us)).toBe(true);
});

test('only public https sites are ever asked', () => {
  expect(publicSite('https://www.nparks.gov.sg/x?y=1')?.hostname).toBe('www.nparks.gov.sg');
  for (const bad of [
    null,
    '',
    'http://a.com',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://localhost/',
    'https://a.internal/',
    'https://a.com:8443/',
    'https://u:p@a.com/',
    'https://2130706433/',
    'https://www.gv.com.sg/',
    'https://shaw.sg/',
    'https://hangoutz.pages.dev/',
    'javascript:alert(1)',
  ])
    // prettier-ignore
    expect([bad, publicSite(bad)]).toEqual([bad, null]);
});
