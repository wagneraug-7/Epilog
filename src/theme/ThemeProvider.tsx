import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';

import { useDatabase } from '@/database/DatabaseProvider';
import { getSetting, setSetting, SETTINGS_KEYS } from '@/database/repositories/settingsRepository';
import { createTheme } from './tokens';
import type { AppTheme, ResolvedTheme, ThemeMode } from './tokens';

interface ThemeContextValue {
  theme: AppTheme;
  mode: ThemeMode;
  resolvedMode: ResolvedTheme;
  setMode: (mode: ThemeMode) => Promise<void>;
  isLoaded: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'dark' || value === 'light' || value === 'system';
}

/**
 * O ThemeProvider fica acima do gate do banco porque as telas de carregamento
 * e de erro (mostradas enquanto o SQLite abre) também usam componentes
 * temáticos. Enquanto `db` é nulo, o tema padrão escuro é usado e a preferência
 * salva é lida assim que o banco fica pronto.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { db } = useDatabase();
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('dark');
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    if (!db) return;
    let active = true;
    getSetting(db, SETTINGS_KEYS.themeMode)
      .then((stored) => {
        if (!active) return;
        if (isThemeMode(stored)) setModeState(stored);
      })
      .catch(() => {
        // O tema padrão escuro continua funcionando mesmo se a leitura falhar.
      })
      .finally(() => {
        if (active) setIsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [db]);

  const setMode = useCallback(
    async (next: ThemeMode) => {
      if (!db) {
        throw new Error('O banco de dados ainda não está pronto.');
      }
      const previous = mode;
      setModeState(next);
      try {
        await setSetting(db, SETTINGS_KEYS.themeMode, next);
      } catch (error) {
        setModeState(previous);
        throw error;
      }
    },
    [db, mode]
  );

  const resolvedMode: ResolvedTheme =
    mode === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : mode;

  const theme = useMemo(() => createTheme(resolvedMode), [resolvedMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, mode, resolvedMode, setMode, isLoaded }),
    [theme, mode, resolvedMode, setMode, isLoaded]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): AppTheme {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme deve ser usado dentro de ThemeProvider.');
  }
  return context.theme;
}

export function useThemeController(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemeController deve ser usado dentro de ThemeProvider.');
  }
  return context;
}
