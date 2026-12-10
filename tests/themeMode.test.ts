import { describe, expect, it } from 'vitest';

import { readThemeMode, resolveTheme } from '../src/ui/themeMode.ts';

describe('theme mode', () => {
  it('draws the chosen theme', () => {
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
  });
  it('is dark by default, also when nothing can be read or an old "system" choice is stored', () => {
    expect(readThemeMode()).toBe('dark'); // no storage in the test environment
    const store: Record<string, string> = { 'l2d-theme': 'system' };
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
    expect(readThemeMode()).toBe('dark');
    store['l2d-theme'] = 'light';
    expect(readThemeMode()).toBe('light');
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });
});
