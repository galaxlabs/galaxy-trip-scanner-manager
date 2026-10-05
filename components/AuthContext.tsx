import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { FrappeClient } from '../services/frappe';
import { cacheCurrentUser, getCachedCurrentUser, isOfflineSaveCandidate } from '../services/offlineQueue';

interface CompanyData {
  company_code?: string;
  company_name?: string;
  legal_name?: string;
  vat_no?: string;
  enable_kashf?: boolean;
}

interface Subscription {
  status: string;
  trial_days_left: number;
  active_days_left: number;
}

interface Permissions {
  company?: string;
  can_create?: boolean;
  can_edit?: boolean;
  can_delete?: boolean;
}

interface User {
  user: string;
  username?: string;
  name?: string;
  full_name: string;
  email?: string;
  mobile_no?: string;
  portal_role?: string;
  company?: string;
  company_data?: CompanyData;
  subscription?: Subscription;
  permissions?: Permissions;
  roles: string[];
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  isAuthenticated: false,
  login: async () => {},
  logout: async () => {},
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const stored = localStorage.getItem('frappe_user');
    const portalToken = localStorage.getItem('frappe_portal_token');
    try {
      if (stored && portalToken) {
        const parsed = JSON.parse(stored);
        const session = await FrappeClient.validatePortalSession();
        if (!session?.user) {
          FrappeClient.clearStoredSession();
          setUser(null);
          return;
        }
        setUser({
          user: parsed.username || parsed.name,
          username: parsed.username || parsed.name,
          name: parsed.name || parsed.username,
          full_name: parsed.full_name || parsed.username,
          email: parsed.email,
          roles: parsed.roles || [],
        });
        await cacheCurrentUser(parsed).catch(() => {});
      } else {
        FrappeClient.clearStoredSession();
        setUser(null);
      }
    } catch (error) {
      if (stored && portalToken && isOfflineSaveCandidate(error)) {
        const parsed = JSON.parse(stored);
        const cached = await getCachedCurrentUser().catch(() => null);
        const offlineUser = cached || parsed;
        setUser({
          user: offlineUser.username || offlineUser.name,
          username: offlineUser.username || offlineUser.name,
          name: offlineUser.name || offlineUser.username,
          full_name: offlineUser.full_name || offlineUser.username,
          email: offlineUser.email,
          roles: offlineUser.roles || [],
        });
        return;
      }
      FrappeClient.clearStoredSession();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      FrappeClient.clearStoredSession();
      setUser(null);
    };
    window.addEventListener('frappe-auth-expired', handleAuthExpired);
    const stored = localStorage.getItem('frappe_user');
    const portalToken = localStorage.getItem('frappe_portal_token');
    if (stored && portalToken) {
      refresh();
    } else {
      FrappeClient.clearStoredSession();
      setLoading(false);
    }
    return () => window.removeEventListener('frappe-auth-expired', handleAuthExpired);
  }, [refresh]);

  const login = useCallback(async (username: string, password: string) => {
    const userData = await FrappeClient.login(username, password);
    await cacheCurrentUser(userData).catch(() => {});
    setUser({
      user: userData.username || userData.name,
      username: userData.username || userData.name,
      name: userData.name || userData.username,
      full_name: userData.full_name || userData.username,
      email: userData.email,
      roles: userData.roles || [],
    });
  }, []);

  const logout = useCallback(async () => {
    await FrappeClient.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{
      user, loading, isAuthenticated: !!user,
      login, logout, refresh,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
