import { create } from 'zustand';
import { io } from 'socket.io-client';

function resolveSocketUrl() {
  const explicit = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '';
  if (/^https?:\/\//i.test(explicit)) {
    return explicit.replace(/\/api\/?$/i, '');
  }
  return import.meta.env.DEV ? 'http://localhost:3000' : undefined;
}

export const useConnectionStore = create((set) => ({
  isConnected: false,
  lastError: null,
  setConnected: (status) => set({ isConnected: status, ...(status ? { lastError: null } : {}) }),
  setLastError: (error) => set({ lastError: error })
}));

export const socket = io(resolveSocketUrl(), {
  path: '/socket.io',
  autoConnect: false,
  withCredentials: true,
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1500,
  reconnectionDelayMax: 8000
});