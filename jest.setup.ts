/* eslint-disable @typescript-eslint/no-require-imports */
// Reanimated 4 runs on react-native-worklets, a separate native module. Neither native
// module exists under Jest, so both are replaced by the mocks the libraries ship.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

// Reanimated 4.7.x bug: its native initializer registers a CSS-animation event handler
// unconditionally, but under Jest it runs on the JS fallback module, which throws for that
// call. No-op just that one function. Remove when a Reanimated release fixes it.
jest.mock('react-native-reanimated/src/css/native/proxy', () => ({
  ...jest.requireActual('react-native-reanimated/src/css/native/proxy'),
  setCSSEventHandler: () => undefined,
}));

// The theme preference is persisted with AsyncStorage, which has no native module under Jest.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
