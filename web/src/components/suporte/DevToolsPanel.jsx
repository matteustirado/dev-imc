import { useRef } from 'react';
import {
  Activity,
  Cpu,
  Database,
  Radio,
  RefreshCw,
  ShieldCheck,
  Wrench,
  Terminal,
  Users,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  FileCode
} from 'lucide-react';
import { useDevConsole } from './useSupport';
import { DevCleanupSection } from './DevCleanupSection';

function formatUptime(seconds) {
  if (!seconds && seconds !== 0) return '-';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function useSmartDragScroll({ onlyWhenScrollable = false } = {}) {
  const ref = useRef(null);
  const drag = useRef({ isDown: false, dragged: false, startY: 0, scrollTop: 0 });

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, textarea, select')) return;
    const el = ref.current;
    if (!el) return;
    if (onlyWhenScrollable && el.scrollHeight <= el.clientHeight) return;
    if (onlyWhenScrollable) e.stopPropagation();

    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = el.scrollTop;
  };

  const onPointerMove = (e) => {
    if (!drag.current.isDown || !ref.current) return;
    const delta = e.clientY - drag.current.startY;
    if (!drag.current.dragged && Math.abs(delta) > 5) {
      drag.current.dragged = true;
      ref.current.style.cursor = 'grabbing';
      if (e.currentTarget.setPointerCapture) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
    if (drag.current.dragged) {
      e.preventDefault();
      ref.current.scrollTop = drag.current.scrollTop - delta * 1.5;
    }
  };

  const onPointerUp = (e) => {
    if (!drag.current.isDown) return;
    drag.current.isDown = false;
    if (ref.current) ref.current.style.cursor = 'grab';
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onClickCapture = (e) => {
    if (drag.current.dragged) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.dragged = false;
    }
  };

  return {
    ref,
    dragProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onClickCapture
    }
  };
}

const TEST_ACTIONS = [
  {
    id: 'socket_ping',
    title: 'Ping Socket.IO (Unidade)',
    desc: 'Dispara um evento de teste isolado para todos os terminais desta unidade.',
    icon: Radio
  },
  {
    id: 'db_benchmark',
    title: 'Benchmark MySQL / Prisma',
    desc: 'Mede SELECT 1 e consultas agregadas paralelas no banco atual.',
    icon: Database
  },
  {
    id: 'force_resync',
    title: 'Forçar Ressincronização',
    desc: 'Invalida caches de operacional, armários, estoque, cardápio e filas do bar.',
    icon: RefreshCw
  },
  {
    id: 'check_integrity',
    title: 'Auditoria de Integridade',
    desc: 'Detecta armários/pulseiras presos em uso ou pedidos pendentes órfãos.',
    icon: ShieldCheck
  },
  {
    id: 'fix_orphan_resources',
    title: 'Liberar Recursos Órfãos',
    desc: 'Libera armários e pulseiras marcados como IN_USE sem check-in aberto.',
    icon: Wrench
  },
  {
    id: 'test_audit',
    title: 'Testar Log de Auditoria',
    desc: 'Grava um registro de teste em AuditEvent para validar escrita.',
    icon: FileCode
  }
];

export function DevToolsPanel({ active = true }) {
  const {
    overview,
    isLoading,
    isFetching,
    refetch,
    testLogs,
    clearLogs,
    runTest,
    isRunningTest,
    runningAction
  } = useDevConsole(active);

  const mainScroll = useSmartDragScroll();
  const terminalsScroll = useSmartDragScroll({ onlyWhenScrollable: true });
  const auditScroll = useSmartDragScroll({ onlyWhenScrollable: true });

  if (isLoading && !overview) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-accent">
        <Loader2 size={28} className="animate-spin" />
        <span className="text-xs font-bold opacity-60">Carregando diagnóstico do servidor...</span>
      </div>
    );
  }

  const runtime = overview?.runtime;
  const counters = overview?.counters;
  const terminals = overview?.connectedTerminals || [];
  const auditLogs = overview?.auditLogs || [];

  return (
    <div
      ref={mainScroll.ref}
      {...mainScroll.dragProps}
      className="flex-1 flex flex-col gap-6 overflow-y-auto no-scrollbar pb-10 pr-1 cursor-grab active:cursor-grabbing select-none"
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        <div className="surface-solid rounded-2xl p-4 border border-solid-border-strong flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
            <Cpu size={13} className="text-accent" /> Runtime Node
          </span>
          <strong className="text-lg font-black text-ink tabular-nums">{runtime?.nodeVersion || '-'}</strong>
          <span className="text-[11px] font-semibold text-ink-muted">
            Uptime: {formatUptime(runtime?.uptimeSeconds)} · {runtime?.environment}
          </span>
        </div>

        <div className="surface-solid rounded-2xl p-4 border border-solid-border-strong flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
            <Activity size={13} className="text-emerald-400" /> Memória & MySQL
          </span>
          <strong className="text-lg font-black text-ink tabular-nums">
            {runtime?.memory?.heapUsedMb ?? 0} MB / {runtime?.memory?.rssMb ?? 0} MB
          </strong>
          <span className="text-[11px] font-semibold text-success tabular-nums">
            Latência DB: {runtime?.dbLatencyMs ?? '-'} ms
          </span>
        </div>

        <div className="surface-solid rounded-2xl p-4 border border-solid-border-strong flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
            <Users size={13} className="text-sky-400" /> Operação Agora
          </span>
          <strong className="text-lg font-black text-ink tabular-nums">
            {counters?.openCheckInsCount ?? 0} abertas · {counters?.pendingBarItems ?? 0} bar
          </strong>
          <span className="text-[11px] font-semibold text-ink-muted tabular-nums">
            Armários: {counters?.lockersInUse ?? 0} uso / {counters?.lockersAvailable ?? 0} livres
          </span>
        </div>

        <div className="surface-solid rounded-2xl p-4 border border-solid-border-strong flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
            <Radio size={13} className="text-warning" /> Terminais Socket
          </span>
          <strong className="text-lg font-black text-ink tabular-nums">{terminals.length} online</strong>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-ink-muted">
              Turno: {counters?.openShiftCode ? `#${counters.openShiftCode}` : 'Fechado'}
            </span>
            <button
              type="button"
              onClick={() => refetch()}
              className="text-[11px] font-bold text-accent hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw size={11} className={isFetching ? 'animate-spin' : ''} /> Atualizar
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 shrink-0">
        <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-2">
          <Terminal size={14} className="text-accent" /> Ferramentas de Diagnóstico & Testes
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {TEST_ACTIONS.map((tool) => {
            const Icon = tool.icon;
            const isBusy = isRunningTest && runningAction === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                disabled={isRunningTest}
                onClick={() => runTest(tool.id)}
                className="surface-solid rounded-2xl p-4 border border-solid-border-strong hover:border-accent/60 text-left flex items-start gap-3.5 transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50 group"
              >
                <div className="w-10 h-10 rounded-xl bg-solid-panel border border-solid-border-strong text-accent group-hover:bg-accent group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                  {isBusy ? <Loader2 size={18} className="animate-spin" /> : <Icon size={18} />}
                </div>
                <div className="flex flex-col min-w-0">
                  <strong className="text-xs font-bold text-ink">{tool.title}</strong>
                  <span className="text-[11px] text-ink-muted mt-0.5 leading-snug">{tool.desc}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <DevCleanupSection openShiftCode={counters?.openShiftCode || ''} />

      {testLogs.length > 0 && (
        <div className="surface-solid rounded-3xl p-5 border border-solid-border-strong flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">Saída dos Testes Executados</span>
            <button
              type="button"
              onClick={clearLogs}
              className="text-[11px] font-bold text-ink-muted hover:text-danger flex items-center gap-1 cursor-pointer"
            >
              <Trash2 size={12} /> Limpar
            </button>
          </div>
          <div className="flex flex-col gap-2 max-h-48 overflow-y-auto no-scrollbar">
            {testLogs.map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-solid-panel border border-solid-border text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  {log.ok ? (
                    <CheckCircle2 size={15} className="text-success shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle size={15} className="text-danger shrink-0 mt-0.5" />
                  )}
                  <span className="font-medium text-ink wrap-break-word">{log.summary}</span>
                </div>
                <span className="text-[10px] font-mono text-ink-muted shrink-0">{log.time}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 shrink-0">
        <div className="surface-solid rounded-3xl p-5 border border-solid-border-strong flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Terminais Conectados ({terminals.length})
          </span>
          <div
            ref={terminalsScroll.ref}
            {...terminalsScroll.dragProps}
            className="flex flex-col gap-2 max-h-64 overflow-y-auto no-scrollbar cursor-grab active:cursor-grabbing"
          >
            {terminals.length === 0 ? (
              <span className="text-xs text-ink-muted opacity-60 py-6 text-center">Nenhum terminal autenticado no momento.</span>
            ) : (
              terminals.map((t) => (
                <div key={t.socketId} className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-solid-panel border border-solid-border text-xs shrink-0">
                  <div className="flex flex-col min-w-0">
                    <strong className="text-ink truncate">{t.name}</strong>
                    <span className="text-[10px] font-mono text-ink-muted truncate">{t.socketId}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-accent-soft text-accent text-[10px] font-bold">
                      {t.role}
                    </span>
                    <span className={`w-2 h-2 rounded-full ${t.sameUnit ? 'bg-success' : 'bg-warning'}`} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="surface-solid rounded-3xl p-5 border border-solid-border-strong flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Trilha de Auditoria Recente ({auditLogs.length})
          </span>
          <div
            ref={auditScroll.ref}
            {...auditScroll.dragProps}
            className="flex flex-col gap-2 max-h-64 overflow-y-auto no-scrollbar cursor-grab active:cursor-grabbing"
          >
            {auditLogs.length === 0 ? (
              <span className="text-xs text-ink-muted opacity-60 py-6 text-center">Nenhum evento de auditoria registrado.</span>
            ) : (
              auditLogs.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-solid-panel border border-solid-border text-xs shrink-0">
                  <div className="flex flex-col min-w-0">
                    <strong className="text-ink font-mono text-[11px] truncate">{ev.action}</strong>
                    <span className="text-[11px] text-ink-muted truncate">
                      {ev.actorName} · {ev.entityType}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-ink-muted shrink-0">
                    {new Date(ev.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
