import { telegramShareUrl, whatsappShareUrl } from './share';

describe('share links', () => {
  const url = 'https://hangoutz.pages.dev/p/abc123';
  const text = 'Are you in for "Saturday & sunset"?';

  it('WhatsApp gets the text and link in one encoded parameter', () => {
    const u = new URL(whatsappShareUrl(text, url));
    expect(u.origin).toBe('https://wa.me');
    expect(u.searchParams.get('text')).toBe(`${text} ${url}`);
  });

  it('Telegram gets the link and text as separate encoded parameters', () => {
    const u = new URL(telegramShareUrl(text, url));
    expect(u.origin + u.pathname).toBe('https://t.me/share/url');
    expect(u.searchParams.get('url')).toBe(url);
    expect(u.searchParams.get('text')).toBe(text);
  });
});
