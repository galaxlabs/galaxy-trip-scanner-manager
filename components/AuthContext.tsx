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
  continueOffline: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  isAuthenticated: false,
  login: async () => {},
  logout: async () => {},
  refresh: async () => {},
  continueOffline: async () => {},
});

function toUser(profile: any): User {
  return {
    ...profile,
    user: profile.user || profile.username || profile.name,
    username: profile.username || profile.user || profile.name,
    name: profile.name || profile.username || profile.user,
    full_name: profile.full_name || profile.username || profile.user || profile.name,
    email: profile.email,
    roles: profile.roles || [],
  };
}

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
        const completeProfile = { ...parsed, ...session };
        setUser(toUser(completeProfile));
        await cacheCurrentUser(completeProfile).catch(() => {});
        void FrappeClient.primeOfflineCache();
      } else {
        FrappeClient.clearStoredSession();
        setUser(null);
      }
    } catch (error) {
      if (stored && portalToken && isOfflineSaveCandidate(error)) {
        const parsed = JSON.parse(stored);
        const cached = await getCachedCurrentUser().catch(() => null);
        const offlineUser = cached || parsed;
        setUser(toUser(offlineUser));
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
    setUser(toUser(userData));
  }, []);

  const continueOffline = useCallback(async () => {
    const cached = await FrappeClient.restoreOfflineSession();
    if (!cached) throw new Error('No saved offline session is available. Login online once first.');
    setUser(toUser(cached));
  }, []);

  const logout = useCallback(async () => {
    await FrappeClient.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{
      user, loading, isAuthenticated: !!user,
      login, logout, refresh, continueOffline,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
