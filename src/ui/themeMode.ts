export type ThemeMode = 'system' | 'light' | 'dark';
export type Theme = 'dark' | 'light';

const KEY = 'l2d-theme';

/** The theme to draw: the chosen one, or the system's when the choice is "follow system". */
export const resolveTheme = (mode: ThemeMode, systemIsLight: boolean): Theme => (mode === 'system' ? (systemIsLight ? 'light' : 'dark') : mode);

/** What the person chose last; following the system until they choose. */
export const readThemeMode = (): ThemeMode => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  } catch {
    return 'system';
  }
};

export const rememberThemeMode = (mode: ThemeMode): void => {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // blocked storage: the choice is just not remembered
  }
};
