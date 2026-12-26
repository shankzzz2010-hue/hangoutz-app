import { isPublicPath } from './routes';

describe('isPublicPath', () => {
  it.each(['/p/abc', '/legal/terms', '/add/sam', '/place/1', '/listing/1', '/_design', '/stats'])(
    '%s opens without an account',
    (p) => expect(isPublicPath(p)).toBe(true),
  );
  it.each(['/', '/home', '/listing/new', '/plan/ai', '/project/new'])(
    '%s waits for the session',
    (p) => expect(isPublicPath(p)).toBe(false),
  );
});
