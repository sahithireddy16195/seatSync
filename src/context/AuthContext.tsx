import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppNotification, CostSharingPolicy, UserPublic } from '../lib/types';

export type AppRoute =
  | '/'
  | '/find-ride'
  | '/offer-ride'
  | '/login'
  | '/signup'
  | '/forgot-password'
  | '/provider-dashboard'
  | '/seeker-dashboard'
  | '/admin'
  | '/notifications'
  | '/about'
  | '/contact'
  | '/faq'
  | '/privacy'
  | '/terms'
  | '/community-guidelines'
  | '/cancellation-policy'
  | '/safety-guidelines';

interface AuthContextValue {
  user: UserPublic | null;
  token: string | null;
  notifications: AppNotification[];
  unreadCount: number;
  policy: CostSharingPolicy | null;
  loadingAuth: boolean;
  setSession: (user: UserPublic, token: string) => void;
  updateUser: (user: UserPublic) => void;
  logout: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Keep bearer token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserPublic | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [policy, setPolicy] = useState<CostSharingPolicy | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(false);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token]
  );

  const refreshNotifications = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      return;
    }
    try {
      const data = await apiFetch<{ notifications: AppNotification[] }>('/api/notifications');
      setNotifications(data.notifications);
    } catch {
      // Ignore transient errors
    }
  }, [apiFetch, token]);

  useEffect(() => {
    fetch('/api/cost-policy')
      .then((r) => r.json())
      .then((d) => {
        if (d?.policy) setPolicy(d.policy);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (token) {
      refreshNotifications();
    } else {
      setNotifications([]);
    }
  }, [token, refreshNotifications]);

  const setSession = useCallback((nextUser: UserPublic, nextToken: string) => {
    setLoadingAuth(false);
    setUser(nextUser);
    setToken(nextToken);
  }, []);

  const updateUser = useCallback((nextUser: UserPublic) => {
    setUser(nextUser);
  }, []);

  const logout = useCallback(async () => {
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Proceed with local cleanup
      }
    }
    setUser(null);
    setToken(null);
    setNotifications([]);
  }, [token]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!token) return;
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    },
    [apiFetch, token]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!token) return;
    await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [apiFetch, token]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        notifications,
        unreadCount,
        policy,
        loadingAuth,
        setSession,
        updateUser,
        logout,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
