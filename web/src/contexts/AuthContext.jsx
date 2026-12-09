import { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { socket, useConnectionStore } from '../store/connectionStore';
import { useChatStore } from '../store/chatStore';
import { useNotificationStore } from '../store/notificationStore';

export const AuthContext = createContext({});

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

  const login = async (username, password) => {
    try {
      await purgeSessionState();
      const response = await api.post('/auth/login', { username, password });
      setUser(response.data.user);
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
    }
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: Boolean(user), loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);