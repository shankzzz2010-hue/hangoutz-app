import { avatarMime, avatarProblem, squareCrop } from './avatarImage';

jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
jest.mock('expo-image-picker', () => ({}));

describe('avatar checks', () => {
  it('reads the type from the picker, a data URI or the file name', () => {
    expect(avatarMime({ mimeType: 'IMAGE/PNG', uri: 'x' })).toBe('image/png');
    expect(avatarMime({ uri: 'data:image/webp;base64,AAA' })).toBe('image/webp');
    expect(avatarMime({ uri: 'file:///a/b/photo.JPG' })).toBe('image/jpeg');
    expect(avatarMime({ uri: 'file:///a/b/photo' })).toBeNull();
  });

  it('accepts JPEG, PNG and WebP up to 5 MB only', () => {
    expect(
      avatarProblem({ mimeType: 'image/jpeg', uri: 'a', fileSize: 5 * 1024 * 1024 }),
    ).toBeNull();
    expect(avatarProblem({ mimeType: 'image/gif', uri: 'a' })).toMatch(/JPEG, PNG or WebP/);
    expect(avatarProblem({ mimeType: 'image/heic', uri: 'a' })).toMatch(/JPEG, PNG or WebP/);
    expect(
      avatarProblem({ mimeType: 'image/png', uri: 'a', fileSize: 5 * 1024 * 1024 + 1 }),
    ).toMatch(/over 5 MB/);
  });

  it('crops the centred square', () => {
    expect(squareCrop(1200, 800)).toEqual({ originX: 200, originY: 0, width: 800, height: 800 });
    expect(squareCrop(600, 900)).toEqual({ originX: 0, originY: 150, width: 600, height: 600 });
  });
});
