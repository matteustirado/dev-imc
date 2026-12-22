import { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, ShoppingCart, RotateCcw, Archive, Monitor, Users, Box, ArrowRight, Loader2, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { canRequestClientBlock } from '../utils/rbac';
import { ConsumptionModal } from '../components/consumo/ConsumptionModal';
import { CheckInModal } from '../components/checkin/CheckInModal';
import { ClientBlockModal } from '../components/checkout/ClientBlockModal';
import { CheckoutModal } from '../components/checkout/CheckoutModal';
import { ReturnModal } from '../components/retorno/ReturnModal';
import { CloseModal } from '../components/fechamento/CloseModal';
import { LockerManagerModal } from '../components/armarios/LockerManagerModal';
import { WorkspaceSectionMotion } from '../hooks/useSpatialMorph';
import { QuickNavBar } from '../components/dashboard/QuickNavBar';
import { OpenShiftModal } from '../components/caixa/OpenShiftModal';
import { StageReveal } from '../components/common/StageReveal';
import { formatCurrency } from '../components/checkin/useCheckIn';
import { AudienceChart } from '../components/operacional/AudienceChart';
import { HistoryModal } from '../components/operacional/HistoryModal';
import { useOperational } from '../components/operacional/useOperational';

async function resolveTargetPdvScreen() {
  if (typeof window.getScreenDetails === 'function') {
    try {
      const details = await window.getScreenDetails();
      const screens = Array.isArray(details?.screens) ? details.screens : [];
      const current = details?.currentScreen || null;

      const secondary =
        screens.find((s) => s !== current && !s.isPrimary) ||
        screens.find((s) => s !== current) ||
        current;

      if (secondary) {
        return {
          left: secondary.availLeft ?? secondary.left ?? 0,
          top: secondary.availTop ?? secondary.top ?? 0,
          width: secondary.availWidth ?? secondary.width ?? window.screen.availWidth,
          height: secondary.availHeight ?? secondary.height ?? window.screen.availHeight
        };
      }
    } catch {
      // Fallback para o monitor atual caso a permissão seja negada ou indisponível
    }
  }

  return {
    left: typeof window.screen?.availLeft === 'number' ? window.screen.availLeft : 0,
    top: typeof window.screen?.availTop === 'number' ? window.screen.availTop : 0,
    width: window.screen?.availWidth || window.innerWidth,
    height: window.screen?.availHeight || window.innerHeight
  };
}

export function Operational({ unitId }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isDeveloper = user?.role === 'DEVELOPER';
  const showClientBlock = canRequestClientBlock(user);
  const [activeModalConfig, setActiveModalConfig] = useState(null);
  const [showDevOpenShift, setShowDevOpenShift] = useState(false);

  const { data: shiftData, refetch: refetchShift, isLoading: isLoadingShift } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => {
      const response = await api.get('/shifts/current');
      return response.data.shift;
    },
    refetchInterval: 30000
  });

  const isShiftOpen = Boolean(shiftData);
  const { data: summary, isLoading: isLoadingSummary } = useOperational(unitId, isShiftOpen || isDeveloper);

  const lockersScrollRef = useRef(null);
  const pdvWindowRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

  const handleShiftOpened = (openedShift) => {
    if (openedShift) {
      queryClient.setQueryData(['current-shift'], openedShift);
    }
    setShowDevOpenShift(false);
    refetchShift();
  };

  const handleOpenModal = (id, e, tab = null) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (id === 'fechamento' && !isShiftOpen && isDeveloper) {
      setShowDevOpenShift(true);
      return;
    }
    const anchor = e?.currentTarget ?? null;
    const rect = anchor?.getBoundingClientRect() ?? null;
    setActiveModalConfig({ id, rect, tab, motion: { anchor, openRect: rect, returnRect: rect } });
  };

  const handleOpenPdvWindow = async (e) => {
    if (e && e.stopPropagation) e.stopPropagation();

    const existing = pdvWindowRef.current;
    if (existing && !existing.closed) {
      try {
        existing.close();
      } catch {
        // Ignora caso o navegador impeça o fechamento direto
      }
      pdvWindowRef.current = null;
    }

    try {
      const channel = new BroadcastChannel('vortice_cfd_sync');
      channel.postMessage({ type: 'CLOSE_PDV' });
      channel.close();
    } catch {
      // BroadcastChannel indisponível
    }

    const target = await resolveTargetPdvScreen();

    const features = [
      'popup=yes',
      'fullscreen=yes',
      `left=${Math.round(target.left)}`,
      `top=${Math.round(target.top)}`,
      `width=${Math.round(target.width)}`,
      `height=${Math.round(target.height)}`,
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no',
      'resizable=yes',
      'scrollbars=no'
    ].join(',');

    const pdvUrl = `${window.location.origin}/?view=pdv&autofs=1`;
    const windowName = `vortice_pdv_${Date.now()}`;
    const opened = window.open(pdvUrl, windowName, features);

    if (opened) {
      pdvWindowRef.current = opened;
      try {
        opened.moveTo(Math.round(target.left), Math.round(target.top));
        opened.resizeTo(Math.round(target.width), Math.round(target.height));
      } catch {
        // Navegador pode restringir reposicionamento após abertura
      }
      opened.focus();
    }
  };

  const handleCloseModal = () => setActiveModalConfig(null);

  const handleQuickSwitch = (moduleId) => {
    if (!moduleId) {
      handleCloseModal();
      return;
    }
    if (moduleId === 'fechamento' && !isShiftOpen && isDeveloper) {
      handleCloseModal();
      setShowDevOpenShift(true);
      return;
    }
    setActiveModalConfig((previous) => ({
      id: moduleId, rect: null, tab: null,
      motion: { ...previous?.motion, openRect: null }
    }));
  };

  const isHistoryActive = activeModalConfig?.id === 'historico';
  const activeGroup = activeModalConfig && !isHistoryActive ? 'operation' : null;

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    drag.current.isDown = true;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = lockersScrollRef.current.scrollTop;
    lockersScrollRef.current.style.cursor = 'grabbing';
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePointerUp = (e) => {
    if (!drag.current.isDown) return;
    drag.current.isDown = false;
    if (lockersScrollRef.current) lockersScrollRef.current.style.cursor = 'grab';
    e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    lockersScrollRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  if (isLoadingShift && !isDeveloper) return null;

  if (!isShiftOpen && !isDeveloper) {
    return (
      <div className="w-full h-full flex items-center justify-center pointer-events-auto">
        <OpenShiftModal onSuccess={handleShiftOpened} />
      </div>
    );
  }

  const metrics = summary?.metrics || {};
  const pricing = summary?.pricing || {};
  const lockersByTier = summary?.lockersByTier || [];
  const recentHistory = summary?.recentHistory || [];
  const shiftShortCode = summary?.shift?.shortCode || (shiftData?.id ? shiftData.id.slice(0, 8).toUpperCase() : 'DEV');

  return (
    <>
      <StageReveal className="workspace-operational pointer-events-auto w-[min(1320px,calc(100vw-24px))] md:w-[min(1320px,calc(100vw-64px))] max-h-full overflow-y-auto no-scrollbar flex flex-col gap-4 md:gap-6 py-1">

        <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 lg:h-72.5 shrink-0">

          <AudienceChart
            chartData={summary?.chartData || []}
            peak={summary?.peak || null}
            currentCount={metrics.activeCheckInsCount ?? 0}
          />

          <div className="surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden relative group">
            <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Painel Operacional</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1 leading-snug">
                    {isShiftOpen ? `Status do turno #${shiftShortCode} e controle de fluxo` : 'Visualização livre no modo DEV (sem turno aberto)'}
                  </p>
                </div>
                <span className="w-8 h-8 rounded-full icon-emerald flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                  <Users size={14} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex items-center justify-between mt-5 md:mt-6 px-1 md:px-2">
                <div className="flex flex-col min-w-0">
                  <span className="text-[11px] font-bold opacity-60 uppercase tracking-wider">Valor Atual</span>
                  <span className="text-3xl sm:text-4xl font-black tabular-nums tracking-tighter mt-1">
                    {formatCurrency(pricing.entryPrice ?? 0)}
                  </span>
                  <span className="text-[11px] font-bold text-success mt-1 truncate max-w-44">
                    {pricing.priceRuleLabel || 'Tarifa Padrão'}
                  </span>
                </div>
                <div className="w-px h-16 bg-current/10 mx-3 sm:mx-6 shrink-0" />
                <div className="flex flex-col items-end shrink-0">
                  <span className="text-[11px] font-bold opacity-60 uppercase tracking-wider">Check-ins Abertos</span>
                  <span className="text-3xl sm:text-4xl font-black tabular-nums tracking-tighter mt-1">
                    {metrics.activeCheckInsCount ?? 0}
                  </span>
                  <span className="text-[11px] font-bold opacity-60 mt-1 tabular-nums">
                    {metrics.totalAvailableLockers ?? 0} armários livres
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 sm:gap-2.5 px-4 sm:px-6 pb-4 sm:pb-6 shrink-0 relative z-10">
              <button type="button" onClick={(e) => handleOpenModal('checkin', e)} className="flex flex-col items-center justify-center gap-1.5 h-16 px-2 rounded-2xl bg-current/5 border border-current/10 border-b-2 hover:bg-current/10 hover:border-current/20 transition-all cursor-pointer group/btn active:translate-y-px active:border-b-transparent">
                <UserPlus size={18} className="opacity-70 group-hover/btn:opacity-100 group-hover/btn:text-accent transition-all group-hover/btn:-translate-y-0.5 shrink-0" />
                <span className="text-[11px] font-bold opacity-80 group-hover/btn:opacity-100 text-center leading-tight">Check-in</span>
              </button>
              <button type="button" onClick={(e) => handleOpenModal('launch_consumption', e)} className="flex flex-col items-center justify-center gap-1.5 h-16 px-2 rounded-2xl bg-current/5 border border-current/10 border-b-2 hover:bg-current/10 hover:border-current/20 transition-all cursor-pointer">
                <ShoppingCart size={18} className="opacity-70 shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-bold opacity-80 text-center leading-tight">Consumo</span>
              </button>
              <div className="min-w-0 rounded-2xl bg-current/5 border border-current/10 overflow-hidden">
              <button type="button" onClick={(e) => handleOpenModal('checkout', e)} className="w-full flex flex-col items-center justify-center gap-1.5 h-16 px-2 rounded-2xl bg-current/5 border border-current/10 border-b-2 hover:bg-current/10 hover:border-current/20 transition-all cursor-pointer group/btn active:translate-y-px active:border-b-transparent">
                <ShoppingCart size={18} className="opacity-70 group-hover/btn:opacity-100 group-hover/btn:text-accent transition-all group-hover/btn:-translate-y-0.5 shrink-0" />
                <span className="text-[11px] font-bold opacity-80 group-hover/btn:opacity-100 text-center leading-tight">Checkout</span>
              </button>
              {showClientBlock && (
                <button type="button" onClick={(e) => handleOpenModal('client_block', e)}
                  className="flex w-full min-h-8 items-center justify-center gap-1 border-t border-current/10 px-1 text-center text-[10px] font-bold cursor-pointer">
                  <ShieldAlert size={12} className="shrink-0" aria-hidden="true" /> Bloquear cliente
                </button>
              )}
              </div>
              <button type="button" onClick={(e) => handleOpenModal('retorno', e)} className="flex flex-col items-center justify-center gap-1.5 h-16 px-2 rounded-2xl bg-current/5 border border-current/10 border-b-2 hover:bg-current/10 hover:border-current/20 transition-all cursor-pointer group/btn active:translate-y-px active:border-b-transparent">
                <RotateCcw size={18} className="opacity-70 group-hover/btn:opacity-100 group-hover/btn:text-accent transition-all group-hover/btn:-translate-y-0.5 shrink-0" />
                <span className="text-[11px] font-bold opacity-80 group-hover/btn:opacity-100 text-center leading-tight">Retorno</span>
              </button>
              <button type="button" onClick={(e) => handleOpenModal('fechamento', e)} className="flex flex-col items-center justify-center gap-1.5 h-16 px-2 rounded-2xl bg-current/5 border border-current/10 border-b-2 hover:bg-current/10 hover:border-current/20 transition-all cursor-pointer group/btn active:translate-y-px active:border-b-transparent">
                <Archive size={18} className="opacity-70 group-hover/btn:opacity-100 group-hover/btn:text-accent transition-all group-hover/btn:-translate-y-0.5 shrink-0" />
                <span className="text-[11px] font-bold opacity-80 group-hover/btn:opacity-100 text-center leading-tight">
                  {isShiftOpen ? 'Fechar Caixa' : 'Abrir Caixa'}
                </span>
              </button>
              <button type="button" onClick={handleOpenPdvWindow} className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center gap-1.5 h-16 px-2 rounded-2xl bg-current/5 border border-current/10 border-b-2 hover:bg-current/10 hover:border-current/20 transition-all cursor-pointer group/btn active:translate-y-px active:border-b-transparent" title="Abrir ou atualizar tela do cliente (PDV) no Monitor 2">
                <Monitor size={18} className="opacity-70 group-hover/btn:opacity-100 group-hover/btn:text-accent transition-all group-hover/btn:-translate-y-0.5 shrink-0" />
                <span className="text-[11px] font-bold opacity-80 group-hover/btn:opacity-100 text-center leading-tight">Abrir PDV</span>
              </button>
            </div>
          </div>

        </div>

        <div className="w-full grid grid-cols-1 lg:grid-cols-4 gap-4 md:gap-6 lg:h-70 shrink-0">

          <div className="lg:col-span-3 surface-glass rounded-3xl md:rounded-4xl flex flex-col overflow-hidden relative group">
            <div className="flex items-start justify-between gap-3 p-5 md:p-6 pb-4 shrink-0 relative z-10">
              <div className="min-w-0">
                <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Histórico de Movimentação</h2>
                <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1 leading-snug">Entradas e saídas recentes registradas no turno #{shiftShortCode}</p>
              </div>

              <button type="button" onClick={(e) => handleOpenModal('historico', e)} className="btn-primary h-9! px-3.5! md:px-4! text-[12px]! shadow-sm cursor-pointer shrink-0">
                Ver Completo <ArrowRight size={14} />
              </button>
            </div>

            <div className="flex-1 overflow-hidden px-4 md:px-6 pb-4 flex flex-col gap-2">
              {isLoadingSummary ? (
                <div className="flex-1 flex items-center justify-center py-6"><Loader2 size={22} className="animate-spin text-accent" /></div>
              ) : recentHistory.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-6 text-xs font-semibold opacity-50">
                  Nenhuma entrada ou saída registrada recentemente.
                </div>
              ) : (
                recentHistory.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2 border-b border-white/5 px-1 md:px-2 shrink-0 pointer-events-none select-none gap-2">
                    <div className="flex items-center gap-2.5 md:gap-4 min-w-0">
                      <span className={`w-18 md:w-20 flex justify-center text-[10px] font-bold px-2 py-1 rounded border shrink-0 ${
                        item.type === 'out'
                          ? 'bg-red-500/10 border-red-500/20 text-red-500'
                          : item.type === 'return'
                            ? 'bg-sky-500/10 border-sky-500/20 text-sky-400'
                            : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
                      }`}>
                        {item.label}
                      </span>
                      <span className="text-[13px] md:text-[14px] font-bold truncate">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-3 md:gap-6 shrink-0">
                      <span className="text-[12px] md:text-[13px] font-bold text-white/80 tabular-nums">{item.comanda}</span>
                      <span className="text-[12px] md:text-[13px] font-bold text-white/50 tabular-nums">{item.time}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-1 surface-glass rounded-3xl md:rounded-4xl flex flex-col overflow-hidden relative group">
            <div className="flex items-start justify-between p-5 md:p-6 pb-2 shrink-0 relative z-10">
              <div>
                <h2 className="text-lg md:text-xl font-semibold tracking-tight">Armários</h2>
                <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1">Ocupação geral</p>
              </div>
              <span className="w-8 h-8 rounded-full icon-amber flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                <Box size={14} strokeWidth={2.5} />
              </span>
            </div>

            <div
              ref={lockersScrollRef}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerMove={handlePointerMove}
              className="flex-1 px-5 md:px-6 pb-5 md:pb-6 pt-2 flex flex-col gap-4 overflow-y-auto no-scrollbar cursor-grab active:cursor-grabbing relative z-10"
            >
              {lockersByTier.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-6 text-xs font-semibold opacity-50 text-center">
                  Nenhum tamanho de armário configurado.
                </div>
              ) : (
                lockersByTier.map((locker) => {
                  const percent = locker.total > 0 ? (locker.occupied / locker.total) * 100 : 0;
                  return (
                    <div key={locker.id} className="flex flex-col gap-1.5 shrink-0 pointer-events-none">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase text-white/90">{locker.label}</span>
                        <span className="text-[10px] font-bold opacity-60 tabular-nums">{locker.occupied}/{locker.total}</span>
                      </div>
                      <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-sky-400 transition-all duration-500 ease-out" style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

        </div>
      </StageReveal>

      <WorkspaceSectionMotion.Provider value={activeModalConfig?.motion ?? null}>
      <div className="workspace-module contents pointer-events-auto" data-open={Boolean(activeGroup) || undefined} data-module={activeModalConfig?.id}>
        {showDevOpenShift && !isShiftOpen && (
          <div
            className="fixed inset-0 z-70 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md"
            onClick={() => setShowDevOpenShift(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md">
              <OpenShiftModal onSuccess={handleShiftOpened} />
            </div>
          </div>
        )}

        {activeModalConfig?.id === 'launch_consumption' && <ConsumptionModal unitId={unitId} originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'checkin' && <CheckInModal unitId={unitId} originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'client_block' && showClientBlock && <ClientBlockModal onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'checkout' && <CheckoutModal unitId={unitId} originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'retorno' && <ReturnModal unitId={unitId} originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'fechamento' && <CloseModal unitId={unitId} originRect={activeModalConfig.rect} initialTab={activeModalConfig.tab} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'armarios' && <LockerManagerModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'historico' && <HistoryModal onClose={handleCloseModal} />}
      </div>
      </WorkspaceSectionMotion.Provider>
      <QuickNavBar activeGroup={activeGroup} activeModule={activeModalConfig?.id} onSwitch={handleQuickSwitch} />
    </>
  );
}
