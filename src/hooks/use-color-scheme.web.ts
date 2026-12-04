import { useColorScheme as useRNColorScheme } from 'react-native';

/**
 * Web can safely fall back to light while the platform color scheme is unknown.
 */
export function useColorScheme() {
  return useRNColorScheme() ?? 'light';
}
