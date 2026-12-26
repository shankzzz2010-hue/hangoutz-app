/**
 * Selectable controls need both accessibilityState and aria-checked (Appendix A):
 * react-native-web ignores accessibilityState.
 */
export function checkA11y(on: boolean) {
  return {
    accessibilityRole: 'checkbox' as const,
    accessibilityState: { checked: on },
    'aria-checked': on,
  };
}
