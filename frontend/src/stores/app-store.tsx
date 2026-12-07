import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { tokenStorage } from '@/services/api-client';
import { repointelApi } from '@/services/repointel-api';
import type { User } from '@/types/api';

type ThemeMode = 'dark' | 'light';

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  theme: ThemeMode;
  toggleTheme: () => void;
  activeRepoId: number | null;
  setActiveRepoId: (id: number | null) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  setAuthenticatedUser: (user: User | null) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('repointel_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [activeRepoId, setActiveRepoIdState] = useState<number | null>(() => {
    const raw = localStorage.getItem('repointel_active_repo');
    if (!raw) return null;
    const num = Number(raw);
    return Number.isInteger(num) && num > 0 ? num : null;
  });
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('repointel_theme', theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.getAccess();
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    try {
      const me = await repointelApi.auth.me();
      setUser(me);
    } catch {
      tokenStorage.clear();
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const setActiveRepoId = useCallback((id: number | null) => {
    setActiveRepoIdState(id);
    if (id === null) {
      localStorage.removeItem('repointel_active_repo');
    } else {
      localStorage.setItem('repointel_active_repo', String(id));
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const logout = useCallback(async () => {
    try {
      if (tokenStorage.getAccess()) {
        await repointelApi.auth.logout();
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      tokenStorage.clear();
      setUser(null);
      setActiveRepoId(null);
    }
  }, [setActiveRepoId]);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authLoading,
      theme,
      toggleTheme,
      activeRepoId,
      setActiveRepoId,
      commandPaletteOpen,
      setCommandPaletteOpen,
      setAuthenticatedUser: setUser,
      logout,
      refreshUser,
    }),
    [
      user,
      authLoading,
      theme,
      toggleTheme,
      activeRepoId,
      setActiveRepoId,
      commandPaletteOpen,
      logout,
      refreshUser,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppStore must be used inside AppProvider');
  }
  return ctx;
}
