import { useState, useRef, useEffect } from 'react';
import { Printer, HardDrive, Wifi, Bug, RefreshCw, Gauge, Loader2, X } from 'lucide-react';

function getDotColor(status) {
  if (status === 'online') return 'bg-emerald-400';
  if (status === 'degraded') return 'bg-amber-400';
  return 'bg-red-500';
}

function formatUptime(seconds) {
  if (seconds === null || seconds === undefined) return '-';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

export function FooterSystemStatus({ health, canOpenSupport, onOpenBugReport, onOpenPrinter }) {
  const [openPanel, setOpenPanel] = useState(null);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!openPanel) return;

    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpenPanel(null);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        setOpenPanel(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openPanel]);

  const togglePanel = (panel) => {
    setOpenPanel((prev) => (prev === panel ? null : panel));
  };

  return (
    <div ref={wrapperRef} className="relative flex items-center gap-3 shrink-0">
      {openPanel && (
        <div className="absolute bottom-14 right-0 w-80 surface-solid rounded-3xl p-5 border border-solid-border-strong shadow-2xl z-50 animate-in fade-in slide-in-from-bottom-2 duration-200 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-solid-border pb-3">
            <div className="flex flex-col">
              <strong className="text-sm font-bold text-ink">
                {openPanel === 'server' ? 'Saúde do Servidor' : 'Conexão & Velocidade'}
              </strong>
              <span className="text-[11px] text-ink-muted">
                {openPanel === 'server' ? 'API Express · MySQL · Socket.IO' : 'Link entre terminal e servidor'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              className="w-7 h-7 rounded-full bg-solid-panel hover:bg-solid-border flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer transition-colors"
            >
              <X size={14} />
            </button>
          </div>

          {openPanel === 'server' ? (
            <>
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted font-semibold">API Vórtice</span>
                  <span className={`font-bold ${health.apiReachable ? 'text-success' : 'text-danger'}`}>
                    {health.apiReachable ? `Online (${health.apiLatencyMs} ms)` : 'Indisponível'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted font-semibold">Banco MySQL</span>
                  <span className={`font-bold ${health.databaseConnected ? 'text-success' : 'text-danger'}`}>
                    {health.databaseConnected ? `Conectado (${health.dbLatencyMs} ms)` : 'Desconectado'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted font-semibold">Tempo Real (Socket)</span>
                  <span className={`font-bold ${health.socketConnected ? 'text-success' : 'text-warning'}`}>
                    {health.socketConnected ? 'Conectado' : 'Reconectando'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted font-semibold">Uptime do Processo</span>
                  <span className="font-bold text-ink tabular-nums">{formatUptime(health.uptimeSeconds)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={health.isCheckingHealth}
                onClick={() => health.refetchHealth()}
                className="btn-secondary w-full h-10! rounded-xl! text-xs! font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={14} className={health.isCheckingHealth ? 'animate-spin' : ''} />
                Verificar Agora
              </button>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted font-semibold">Status da Rede</span>
                  <span className={`font-bold ${health.isOnline ? 'text-success' : 'text-danger'}`}>
                    {health.isOnline ? 'Conectado' : 'Sem Internet'}
                  </span>
                </div>
                {health.browserNet.effectiveType && (
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted font-semibold">Perfil Estimado</span>
                    <span className="font-bold text-ink uppercase">
                      {health.browserNet.effectiveType}
                      {health.browserNet.downlink !== null ? ` · ~${health.browserNet.downlink} Mbps` : ''}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted font-semibold">Latência (Ping)</span>
                  <span className="font-bold text-ink tabular-nums">
                    {health.speedResult
                      ? `${health.speedResult.pingMs} ms`
                      : health.apiLatencyMs
                        ? `${health.apiLatencyMs} ms`
                        : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted font-semibold">Download Servidor</span>
                  <span className="font-bold text-accent tabular-nums">
                    {health.speedResult ? `${health.speedResult.downloadMbps} Mbps` : 'Não testado'}
                  </span>
                </div>
                {health.speedResult?.testedAt && (
                  <span className="text-[10px] text-ink-muted text-right">
                    Último teste às {health.speedResult.testedAt}
                  </span>
                )}
                {health.speedError && (
                  <span className="text-[11px] font-bold text-danger">{health.speedError}</span>
                )}
              </div>

              <button
                type="button"
                disabled={!health.isOnline || health.isTestingSpeed}
                onClick={health.runSpeedTest}
                className="btn-primary w-full h-10! rounded-xl! text-xs! font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {health.isTestingSpeed ? <Loader2 size={14} className="animate-spin" /> : <Gauge size={14} />}
                {health.isTestingSpeed ? 'Medindo Velocidade...' : 'Testar Velocidade'}
              </button>
            </>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={(e) => {
          setOpenPanel(null);
          if (onOpenPrinter) onOpenPrinter(e);
        }}
        className="w-11 h-11 rounded-full flex items-center justify-center surface-glass relative transition-transform active:scale-95 cursor-pointer hover:bg-white/10"
        title="Impressora Térmica & Reimpressão"
      >
        <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400 border-[1.5px] border-transparent" />
        <Printer size={18} />
      </button>

      <button
        type="button"
        onClick={() => togglePanel('server')}
        className={`w-11 h-11 rounded-full flex items-center justify-center surface-glass relative transition-transform active:scale-95 cursor-pointer hover:bg-white/10 ${openPanel === 'server' ? 'bg-white/15 text-accent' : ''}`}
        title={
          health.serverState === 'online'
            ? 'Servidor e Banco Operacionais'
            : health.serverState === 'degraded'
              ? 'API Online · Socket Reconectando'
              : 'Servidor ou Banco Indisponível'
        }
      >
        <span className={`absolute top-2 right-2 w-2 h-2 rounded-full border-[1.5px] border-transparent ${getDotColor(health.serverState)}`} />
        <HardDrive size={18} />
      </button>

      <button
        type="button"
        onClick={() => togglePanel('network')}
        className={`w-11 h-11 rounded-full flex items-center justify-center surface-glass relative transition-transform active:scale-95 cursor-pointer hover:bg-white/10 ${openPanel === 'network' ? 'bg-white/15 text-accent' : ''}`}
        title={health.isOnline ? 'Internet Conectada · Clique para testar velocidade' : 'Sem Conexão'}
      >
        <span className={`absolute top-2 right-2 w-2 h-2 rounded-full border-[1.5px] border-transparent ${getDotColor(health.networkState)}`} />
        <Wifi size={18} />
      </button>

      {canOpenSupport && (
        <button
          type="button"
          onClick={onOpenBugReport}
          className="w-11 h-11 rounded-full flex items-center justify-center surface-glass transition-transform active:scale-95 cursor-pointer hover:bg-white/10 text-warning"
          title="Suporte / Reportar Problema"
        >
          <Bug size={18} />
        </button>
      )}
    </div>
  );
}