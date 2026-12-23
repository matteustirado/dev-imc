import { createContext, useState, useEffect, useContext, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  api,
  classifyApiError,
  API_UNAUTHORIZED_EVENT,
  API_TRANSIENT_ERROR_EVENT,
  API_RECOVERED_EVENT
} from '../services/api';
import { socket, useConnectionStore } from '../store/connectionStore';
import { useChatStore } from '../store/chatStore';
import { useNotificationStore } from '../store/notificationStore';

export const AuthContext = createContext({});

const AUTH_SYNC_CHANNEL = 'vortice_auth_sync';
const AUTH_SYNC_STORAGE_KEY = 'vortice_auth_sync_event';
const CLOSING_SHIFT_FLAG = 'vortice_closing_shift';

function isClosingShiftInThisTab() {
  try {
    return sessionStorage.getItem(CLOSING_SHIFT_FLAG) === '1';
  } catch {
    return false;
  }
}

function waitForTransition(ms) {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createTabId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function clearCustomerDisplayMirror() {
  try {
    const channel = new BroadcastChannel('vortice_cfd_sync');
    channel.postMessage({ type: 'CLEAR' });
    channel.close();
  } catch {
    return;
  }
}

function shouldPrefetchCurrentShift(user) {
  if (!user?.role) return false;
  if (['NONE', 'ATTENDANT', 'BARMAN', 'MARKETING'].includes(user.role)) return false;
  if (['CONSUMPTION', 'MARKETING', 'DJ', 'SYSTEM'].includes(user.effectiveRole)) return false;
  return true;
}

export const AuthProvider = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [isRetryingAuth, setIsRetryingAuth] = useState(false);
  const [authTransition, setAuthTransition] = useState('idle');

  const userRef = useRef(null);
  const authErrorRef = useRef(null);
  const isLoggingOutRef = useRef(false);
  const tabIdRef = useRef(createTabId());
  const channelRef = useRef(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    authErrorRef.current = authError;
  }, [authError]);

  const purgeSessionState = useCallback(
    async ({ clearTabView = false } = {}) => {
      await queryClient.cancelQueries();
      queryClient.clear();

      useChatStore.getState().resetChatStore();
      useNotificationStore.getState().resetNotificationStore();
      useConnectionStore.getState().setConnected(false);
      useConnectionStore.getState().setLastError(null);

      if (socket.connected) {
        socket.disconnect();
      }

      if (clearTabView) {
        try {
          sessionStorage.removeItem('vortice_tab_view');
          const url = new URL(window.location.href);
          if (url.searchParams.has('view')) {
            url.searchParams.delete('view');
          }
          const nextPath = url.pathname === '/dashboard' ? '/' : url.pathname;
          window.history.replaceState(null, '', `${nextPath}${url.search}${url.hash}`);
        } catch {
          return;
        }
      }

      clearCustomerDisplayMirror();
    },
    [queryClient]
  );

  const broadcastAuthEvent = useCallback((type, userId = null) => {
    const payload = {
      type,
      userId,
      tabId: tabIdRef.current,
      ts: Date.now()
    };

    try {
      channelRef.current?.postMessage(payload);
    } catch {
      return;
    }

    try {
      localStorage.setItem(AUTH_SYNC_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      return;
    }
  }, []);

  const verifySession = useCallback(
    async ({ clearTabOnUserChange = false } = {}) => {
      try {
        const response = await api.get('/auth/me', {
          timeout: 10000,
          skipGlobalErrorBanner: true
        });
        const nextUser = response.data.user;

        if (clearTabOnUserChange && userRef.current && userRef.current.id !== nextUser?.id) {
          await purgeSessionState({ clearTabView: true });
        }

        if (shouldPrefetchCurrentShift(nextUser)) {
          await queryClient.prefetchQuery({
            queryKey: ['current-shift'],
            queryFn: async () => {
              const res = await api.get('/shifts/current', { skipGlobalErrorBanner: true });
              return res.data.shift;
            }
          }).catch(() => {});
        }

        setUser(nextUser);
        setAuthError(null);
        return { ok: true, user: nextUser };
      } catch (error) {
        const classified = classifyApiError(error);

        if (classified.kind === 'unauthorized') {
          await purgeSessionState({ clearTabView: clearTabOnUserChange });
          setUser(null);
          setAuthError(null);
          return { ok: false, error: classified };
        }

        setAuthError(classified);
        return { ok: false, error: classified };
      }
    },
    [purgeSessionState, queryClient]
  );

  const retryAuth = useCallback(async () => {
    setIsRetryingAuth(true);
    try {
      const result = await verifySession();
      if (result.ok) {
        queryClient.invalidateQueries();
        if (!socket.connected) {
          socket.connect();
        }
      }
      return result;
    } finally {
      setIsRetryingAuth(false);
    }
  }, [verifySession, queryClient]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function checkInitialAuth() {
      try {
        await verifySession();
      } finally {
        if (active) setLoading(false);
      }
    }

    checkInitialAuth();
    return () => {
      active = false;
    };
  }, [verifySession]);

  useEffect(() => {
    const handleApiUnauthorized = async () => {
      if (isClosingShiftInThisTab() || isLoggingOutRef.current) return;
      if (!userRef.current) return;
      await purgeSessionState();
      setUser(null);
      setAuthError(null);
    };

    const handleApiTransientError = (event) => {
      if (!userRef.current) return;
      if (event?.detail) {
        setAuthError(event.detail);
      }
    };

    const handleApiRecovered = () => {
      if (userRef.current && authErrorRef.current?.retryable) {
        setAuthError(null);
      }
    };

    const handleOnline = () => {
      if (authErrorRef.current?.retryable) {
        retryAuth();
      }
    };

    window.addEventListener(API_UNAUTHORIZED_EVENT, handleApiUnauthorized);
    window.addEventListener(API_TRANSIENT_ERROR_EVENT, handleApiTransientError);
    window.addEventListener(API_RECOVERED_EVENT, handleApiRecovered);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener(API_UNAUTHORIZED_EVENT, handleApiUnauthorized);
      window.removeEventListener(API_TRANSIENT_ERROR_EVENT, handleApiTransientError);
      window.removeEventListener(API_RECOVERED_EVENT, handleApiRecovered);
      window.removeEventListener('online', handleOnline);
    };
  }, [purgeSessionState, retryAuth]);

  useEffect(() => {
    const handleRemoteAuthEvent = async (payload) => {
      if (!payload || payload.tabId === tabIdRef.current) return;

      if (payload.type === 'LOGOUT') {
        await purgeSessionState({ clearTabView: true });
        setUser(null);
        setAuthError(null);
      } else if (payload.type === 'LOGIN') {
        await verifySession({ clearTabOnUserChange: true });
      }
    };

    let channel = null;
    try {
      channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      channel.onmessage = (event) => {
        handleRemoteAuthEvent(event.data);
      };
      channelRef.current = channel;
    } catch {
      channelRef.current = null;
    }

    const handleStorage = (event) => {
      if (event.key !== AUTH_SYNC_STORAGE_KEY || !event.newValue) return;
      try {
        const payload = JSON.parse(event.newValue);
        handleRemoteAuthEvent(payload);
      } catch {
        return;
      }
    };

    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('storage', handleStorage);
      if (channel) {
        channel.close();
      }
      channelRef.current = null;
    };
  }, [purgeSessionState, verifySession]);

  const completeStaffLogin = useCallback(async (loggedUser) => {
    const shouldPrefetchShift = shouldPrefetchCurrentShift(loggedUser);

    setAuthTransition('entering');
    await Promise.allSettled([
      waitForTransition(320),
      ...(shouldPrefetchShift
        ? [
            queryClient.prefetchQuery({
              queryKey: ['current-shift'],
              queryFn: async () => {
                const res = await api.get('/shifts/current', { skipGlobalErrorBanner: true });
                return res.data.shift;
              }
            })
          ]
        : [])
    ]);

    setAuthError(null);
    setUser(loggedUser);
    broadcastAuthEvent('LOGIN', loggedUser?.id || null);
    setAuthTransition('idle');
    return { success: true };
  }, [broadcastAuthEvent, queryClient]);

  const login = useCallback(async (username, password) => {
    try {
      await purgeSessionState();
      const response = await api.post('/auth/login', { username, password });
      return completeStaffLogin(response.data.user);
    } catch (error) {
      setAuthTransition('idle');
      const classified = classifyApiError(error);
      return {
        success: false,
        message: classified.message,
        errorKind: classified.kind
      };
    }
  }, [purgeSessionState, completeStaffLogin]);

  const loginWithBadge = useCallback(async (badgeKey) => {
    try {
      await purgeSessionState();
      const response = await api.post('/auth/badge-login', { badgeKey });
      return completeStaffLogin(response.data.user);
    } catch (error) {
      setAuthTransition('idle');
      const classified = classifyApiError(error);
      return {
        success: false,
        message: classified.message,
        errorKind: classified.kind
      };
    }
  }, [purgeSessionState, completeStaffLogin]);

  const logout = useCallback(async (options) => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    const immediate = Boolean(options && typeof options === 'object' && options.immediate === true);

    try {
      if (!immediate && userRef.current) {
        setAuthTransition('exiting');
        await Promise.allSettled([
          api.post('/auth/logout'),
          waitForTransition(300)
        ]);
      } else {
        await api.post('/auth/logout');
      }
    } catch {
      return;
    } finally {
      await purgeSessionState({ clearTabView: true });
      setAuthError(null);
      setUser(null);
      broadcastAuthEvent('LOGOUT', null);
      setAuthTransition('idle');
      isLoggingOutRef.current = false;
    }
  }, [purgeSessionState, broadcastAuthEvent]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        authError,
        isRetryingAuth,
        authTransition,
        retryAuth,
        clearAuthError,
        login,
        loginWithBadge,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
