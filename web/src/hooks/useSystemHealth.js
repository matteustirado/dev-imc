import { useState, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';

function readBrowserConnection() {
  if (typeof navigator === 'undefined') {
    return { downlink: null, effectiveType: null, rtt: null };
  }
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!conn) {
    return { downlink: null, effectiveType: null, rtt: null };
  }
  return {
    downlink: typeof conn.downlink === 'number' ? conn.downlink : null,
    effectiveType: conn.effectiveType || null,
    rtt: typeof conn.rtt === 'number' ? conn.rtt : null
  };
}

export function useSystemHealth(socket, enabled = true) {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket?.connected));
  const [browserNet, setBrowserNet] = useState(() => readBrowserConnection());
  const [isTestingSpeed, setIsTestingSpeed] = useState(false);
  const [speedResult, setSpeedResult] = useState(null);
  const [speedError, setSpeedError] = useState('');

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const handleConnChange = () => setBrowserNet(readBrowserConnection());
    if (conn && conn.addEventListener) {
      conn.addEventListener('change', handleConnChange);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (conn && conn.removeEventListener) {
        conn.removeEventListener('change', handleConnChange);
      }
    };
  }, []);

  useEffect(() => {
    if (!socket) {
      setSocketConnected(false);
      return;
    }

    setSocketConnected(Boolean(socket.connected));

    const handleConnect = () => setSocketConnected(true);
    const handleDisconnect = () => setSocketConnected(false);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleDisconnect);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleDisconnect);
    };
  }, [socket]);

  const {
    data: healthData,
    isError: isHealthError,
    isFetching: isCheckingHealth,
    refetch: refetchHealth
  } = useQuery({
    queryKey: ['system-health-ready'],
    queryFn: async () => {
      const start = performance.now();
      const response = await api.get('/health/ready', {
        params: { t: Date.now() },
        timeout: 5000
      });
      const apiLatencyMs = Math.max(1, Math.round(performance.now() - start));
      return {
        ...response.data,
        apiLatencyMs
      };
    },
    enabled: Boolean(enabled) && isOnline,
    refetchInterval: 15000,
    retry: 0
  });

  const runSpeedTest = useCallback(async () => {
    if (!isOnline || isTestingSpeed) return;

    setIsTestingSpeed(true);
    setSpeedError('');

    try {
      const pingStart = performance.now();
      await api.get('/health/live', { params: { t: Date.now() }, timeout: 5000 });
      const pingMs = Math.max(1, Math.round(performance.now() - pingStart));

      const payloadBytes = 524288;
      const dlStart = performance.now();
      const response = await api.get('/health/speed', {
        params: { bytes: payloadBytes, t: Date.now() },
        responseType: 'arraybuffer',
        timeout: 15000
      });
      const dlSeconds = Math.max(0.001, (performance.now() - dlStart) / 1000);
      const receivedBytes = response.data?.byteLength || payloadBytes;
      const downloadMbps = Number(((receivedBytes * 8) / dlSeconds / 1000000).toFixed(1));

      setSpeedResult({
        pingMs,
        downloadMbps,
        testedAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    } catch {
      setSpeedError('Não foi possível medir a velocidade com o servidor.');
    } finally {
      setIsTestingSpeed(false);
    }
  }, [isOnline, isTestingSpeed]);

  const databaseConnected = !isHealthError && healthData?.database === 'connected';
  const apiReachable = isOnline && !isHealthError && healthData?.status === 'ready';

  let serverState = 'offline';
  if (apiReachable && databaseConnected && socketConnected) {
    serverState = 'online';
  } else if (apiReachable && databaseConnected) {
    serverState = 'degraded';
  }

  let networkState = 'offline';
  if (isOnline) {
    const activePing = speedResult?.pingMs ?? healthData?.apiLatencyMs ?? browserNet.rtt ?? 0;
    networkState = activePing > 350 ? 'degraded' : 'online';
  }

  return {
    isOnline,
    socketConnected,
    apiReachable,
    databaseConnected,
    serverState,
    networkState,
    apiLatencyMs: healthData?.apiLatencyMs ?? null,
    dbLatencyMs: healthData?.dbLatencyMs ?? null,
    uptimeSeconds: healthData?.uptimeSeconds ?? null,
    browserNet,
    speedResult,
    speedError,
    isTestingSpeed,
    isCheckingHealth,
    refetchHealth,
    runSpeedTest
  };
}