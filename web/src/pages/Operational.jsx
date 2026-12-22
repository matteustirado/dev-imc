import { useState, useRef, useContext } from 'react';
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
import { useScrollGrab } from '../hooks/useScrollGrab';
import { formatCurrency } from '../components/checkin/useCheckIn';
import { AudienceChart } from '../components/operacional/AudienceChart';
import { WorkspaceNavigation } from '../components/dashboard/WorkspaceNavigation';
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
  const { onOpenHistory } = useContext(WorkspaceNavigation) ?? {};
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

  const pdvWindowRef = useRef(null);
  const lockersGrab = useScrollGrab();
  const historyGrab = useScrollGrab();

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

  const activeGroup = activeModalConfig ? 'operation' : null;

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

  return (
    <>
      <StageReveal className="workspace-operational pointer-events-auto no-scrollbar">
        <div className="operational-top">
          <AudienceChart
            chartData={summary?.chartData || []}
            peak={summary?.peak || null}
            currentCount={metrics.activeCheckInsCount ?? 0}
          />

          <section className="operational-panel operational-actions-panel surface-glass-card">
            <header className="operational-panel-header">
              <div>
                <h2>Painel Operacional</h2>
              </div>
              <span className="workspace-icon" data-tone="return"><Users size={17} aria-hidden="true" /></span>
            </header>
            <div className="operational-metrics">
              <div>
                <span>Valor atual</span>
                <strong>{formatCurrency(pricing.entryPrice ?? 0)}</strong>
              </div>
              <div>
                <span>Check-ins abertos</span>
                <strong>{metrics.activeCheckInsCount ?? 0}</strong>
              </div>
            </div>
            <div className="operational-actions">
              {[
                ['checkin', 'Check-in', UserPlus, 'entrada'],
                ['launch_consumption', 'Consumo', ShoppingCart, 'neutral'],
                ['checkout', 'Checkout', ShoppingCart, 'entrada'],
                ['retorno', 'Retorno', RotateCcw, 'return'],
                ['fechamento', isShiftOpen ? 'Fechar Caixa' : 'Abrir Caixa', Archive, 'cash']
              ].map(([id, label, Icon, tone]) => (
                <div key={id} className="operational-action-tile" data-tone={tone}>
                  <button type="button" className="operational-action-main" onClick={(event) => handleOpenModal(id, event)}>
                    <Icon size={21} aria-hidden="true" /><span>{label}</span>
                  </button>
                  {id === 'checkout' && showClientBlock && (
                    <button type="button" className="operational-block-action" onClick={(event) => handleOpenModal('client_block', event)}>
                      <ShieldAlert size={13} aria-hidden="true" /><span>Bloquear cliente</span>
                    </button>
                  )}
                </div>
              ))}
              <div className="operational-action-tile" data-tone="neutral">
                <button type="button" className="operational-action-main" onClick={handleOpenPdvWindow} title="Abrir ou atualizar tela do cliente (PDV) no Monitor 2">
                  <Monitor size={21} aria-hidden="true" /><span>Abrir PDV</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        <div className="operational-bottom">
          <section className="operational-panel operational-history surface-glass">
            <header className="operational-panel-header">
              <div><h2>Histórico de Movimentação</h2><p>Entradas e saídas recentes</p></div>
              <button type="button" onClick={onOpenHistory} disabled={!onOpenHistory} aria-label="Ver histórico completo" className="operational-history-open">
                <span>Ver completo</span><ArrowRight size={16} aria-hidden="true" />
              </button>
            </header>
            <div {...historyGrab} className="operational-history-list no-scrollbar">
              {isLoadingSummary ? (
                <div className="operational-empty"><Loader2 size={22} className="animate-spin" /></div>
              ) : recentHistory.length === 0 ? (
                <p className="operational-empty">Nenhuma movimentação recente.</p>
              ) : recentHistory.map((item) => (
                <div key={item.id} className="operational-history-row">
                  <span className="operational-history-kind" data-kind={item.type}>{item.label}</span>
                  <strong title={item.name}>{item.name}</strong>
                  <span className="operational-history-code">{item.comanda}</span>
                  <time>{item.time}</time>
                </div>
              ))}
            </div>
          </section>

          <section className="operational-panel operational-lockers surface-glass">
            <header className="operational-panel-header">
              <div><h2>Armários</h2><p>Ocupação geral</p></div>
              <span className="workspace-icon" data-tone="cash"><Box size={17} aria-hidden="true" /></span>
            </header>
            <div {...lockersGrab} className="operational-locker-list no-scrollbar">
              {lockersByTier.length === 0 ? (
                <p className="operational-empty">Nenhum tamanho de armário configurado.</p>
              ) : lockersByTier.map((locker) => {
                const percent = locker.total > 0 ? (locker.occupied / locker.total) * 100 : 0;
                return (
                  <div key={locker.id} className="operational-locker-row">
                    <div><strong>{locker.label}</strong><span>{locker.occupied}/{locker.total}</span></div>
                    <div className="operational-locker-track" role="meter" aria-label={locker.label}
                      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
                      <span style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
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
      </div>
      </WorkspaceSectionMotion.Provider>
      <QuickNavBar activeGroup={activeGroup} activeModule={activeModalConfig?.id} onSwitch={handleQuickSwitch} />
    </>
  );
}
