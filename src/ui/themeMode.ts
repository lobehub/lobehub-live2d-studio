export type ThemeMode = 'light' | 'dark';
export type Theme = 'dark' | 'light';

const KEY = 'l2d-theme';

/** The theme to draw: the one chosen. */
export const resolveTheme = (mode: ThemeMode): Theme => mode;

/** What the person chose last; dark until they choose (an earlier "follow system" choice also becomes dark). */
export const readThemeMode = (): ThemeMode => {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

export const rememberThemeMode = (mode: ThemeMode): void => {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // blocked storage: the choice is just not remembered
  }
};
