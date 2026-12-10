import { createContext, useState, useEffect, useContext, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { socket, useConnectionStore } from '../store/connectionStore';
import { useChatStore } from '../store/chatStore';
import { useNotificationStore } from '../store/notificationStore';

export const AuthContext = createContext({});

const AUTH_SYNC_CHANNEL = 'vortice_auth_sync';
const AUTH_SYNC_STORAGE_KEY = 'vortice_auth_sync_event';

function createTabId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback abaixo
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

export const AuthProvider = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const tabIdRef = useRef(createTabId());
  const channelRef = useRef(null);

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
            window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
          }
        } catch {
          // Ambiente sem acesso a sessionStorage/history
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
      // ignora se BroadcastChannel não estiver disponível
    }

    try {
      localStorage.setItem(AUTH_SYNC_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignora se localStorage estiver bloqueado
    }
  }, []);

  const syncFromCurrentCookie = useCallback(async () => {
    await purgeSessionState({ clearTabView: true });
    try {
      const response = await api.get('/auth/me');
      setUser(response.data.user);
    } catch {
      setUser(null);
    }
  }, [purgeSessionState]);

  useEffect(() => {
    let active = true;

    async function checkAuth() {
      try {
        const response = await api.get('/auth/me');
        if (active) setUser(response.data.user);
      } catch {
        if (active) {
          setUser(null);
          await purgeSessionState();
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    checkAuth();
    return () => {
      active = false;
    };
  }, [purgeSessionState]);

  useEffect(() => {
    const handleRemoteAuthEvent = async (payload) => {
      if (!payload || payload.tabId === tabIdRef.current) return;

      if (payload.type === 'LOGOUT') {
        await purgeSessionState({ clearTabView: true });
        setUser(null);
      } else if (payload.type === 'LOGIN') {
        await syncFromCurrentCookie();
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
  }, [purgeSessionState, syncFromCurrentCookie]);

  const login = async (username, password) => {
    try {
      await purgeSessionState();
      const response = await api.post('/auth/login', { username, password });
      const loggedUser = response.data.user;
      setUser(loggedUser);
      broadcastAuthEvent('LOGIN', loggedUser?.id || null);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.error || 'Erro ao conectar no servidor'
      };
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Prossegue com limpeza local mesmo se a sessão já tiver expirado
    } finally {
      await purgeSessionState({ clearTabView: true });
      setUser(null);
      broadcastAuthEvent('LOGOUT', null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: Boolean(user), loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);