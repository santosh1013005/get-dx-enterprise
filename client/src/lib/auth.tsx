import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiGet, apiSend, UNAUTHORIZED_EVENT, type AuthUser, type Role } from './api';

interface AuthState {
  user: AuthUser | null;
  enabled: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  user: null,
  enabled: true,
  loading: true,
  login: async () => {},
  logout: async () => {},
});

const GUEST: AuthUser = {
  id: 0,
  email: '',
  name: 'Guest',
  role: 'org_viewer',
  teamId: null,
  disabled: false,
  createdAt: '',
  lastLoginAt: null,
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  org_viewer: 'Org viewer',
  team_viewer: 'Team viewer',
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGet<{ enabled: boolean }>('/auth/config')
      .then(async ({ enabled }) => {
        setEnabled(enabled);
        if (!enabled) return setUser(GUEST);
        const r = await apiGet<{ user: AuthUser }>('/auth/me').catch(() => null);
        setUser(r?.user ?? null);
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const r = await apiSend<{ user: AuthUser }>('POST', '/auth/login', { email, password });
    setUser(r.user);
  }, []);

  const logout = useCallback(async () => {
    await apiSend('POST', '/auth/logout').catch(() => {});
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, enabled, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
