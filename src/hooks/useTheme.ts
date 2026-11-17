import { useEffect, useState } from 'react';
import type { ThemeMode } from '@/src/types';

const THEME_STORAGE_KEY = 'shopflow_theme_mode';

export function useTheme(initialMode?: ThemeMode) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
    return saved || initialMode || 'system';
  });

  useEffect(() => {
    if (initialMode && !localStorage.getItem(THEME_STORAGE_KEY)) {
      setThemeState(initialMode);
    }
  }, [initialMode]);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark = theme === 'dark' || (theme === 'system' && mediaQuery.matches);
      root.classList.toggle('dark', isDark);
    };

    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [theme]);

  const setTheme = (mode: ThemeMode) => {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
    setThemeState(mode);
  };

  return { theme, setTheme };
}
