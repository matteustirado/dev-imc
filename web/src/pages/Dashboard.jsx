import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Lock, RotateCcw, Archive, Replace } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveRole } from '../utils/rbac';

import { CheckInModal } from '../components/checkin/CheckInModal';
import { formatCurrency } from '../components/checkin/useCheckIn';
import { CheckoutModal } from '../components/checkout/CheckoutModal';
import { BlockConsumptionModal } from '../components/checkout/BlockConsumptionModal';
import { ReturnModal } from '../components/retorno/ReturnModal';
import { BlockReturnsModal } from '../components/retorno/BlockReturnsModal';
import { CloseModal } from '../components/fechamento/CloseModal';
import { TeamModal } from '../components/team/TeamModal';
import { ClientsModal } from '../components/clientes/ClientsModal';
import { MenuModal } from '../components/cardapio/MenuModal';
import { LockerManagerModal } from '../components/armarios/LockerManagerModal';
import { SwapLockerModal } from '../components/armarios/SwapLockerModal';
import { StockModal } from '../components/estoque/StockModal';
import { ReportsModal } from '../components/relatorios/ReportsModal';
import { VoucherModal } from '../components/vouchers/VoucherModal';
import { LostFoundModal } from '../components/ap/LostFoundModal';
import { SystemModal } from '../components/sistemas/SystemModal';
import { SupportModal } from '../components/suporte/SupportModal';
import { SpatialCarousel } from '../components/dashboard/SpatialCarousel';
import { QuickNavBar } from '../components/dashboard/QuickNavBar';
import { OpenShiftModal } from '../components/caixa/OpenShiftModal';
import { StageReveal } from '../components/common/StageReveal';
import { useOperational } from '../components/operacional/useOperational';

export function Dashboard({ unitId, currentView }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const effectiveRole = resolveEffectiveRole(user);
  const isDeveloper = user?.role === 'DEVELOPER';
  const canAccessClients = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(effectiveRole);
  const canAccessReports = effectiveRole === 'ADMIN' || effectiveRole === 'DEVELOPER';
  const canAccessSystems = effectiveRole === 'ADMIN' || effectiveRole === 'DEVELOPER';
  const canAccessSupportDev = isDeveloper && currentView === 'dev';

  const [activeModalConfig, setActiveModalConfig] = useState(null);
  const [showDevOpenShift, setShowDevOpenShift] = useState(false);

  const { data: shiftData, refetch: refetchShift, isLoading } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => {
      const response = await api.get('/shifts/current');
      return response.data.shift;
    },
    refetchInterval: 30000
  });

  const isShiftOpen = Boolean(shiftData);
  const { data: summary } = useOperational(unitId, isShiftOpen || isDeveloper);

  const handleShiftOpened = (openedShift) => {
    if (openedShift) {
      queryClient.setQueryData(['current-shift'], openedShift);
    }
    setShowDevOpenShift(false);
    refetchShift();
  };

  const handleOpenModal = (id, e, tab = null) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (id === 'clientes' && !canAccessClients) return;
    if (id === 'relatorios' && !canAccessReports) return;
    if (id === 'sistemas' && !canAccessSystems) return;
    if (id === 'suporte_dev' && !canAccessSupportDev) return;
    if (id === 'fechamento' && !isShiftOpen && isDeveloper) {
      setShowDevOpenShift(true);
      return;
    }
    const rect = e?.currentTarget ? e.currentTarget.getBoundingClientRect() : null;
    setActiveModalConfig({ id, rect, tab });
  };

  const handleCloseModal = () => setActiveModalConfig(null);

  const BASE_MODULES = [
    { id: 'armarios', title: 'Armários', desc: 'Mapeamento e chaves', active: true },
    { id: 'cardapio', title: 'Cardápio', desc: 'Produtos e preços', active: true },
    { id: 'cupons', title: 'Vouchers', desc: 'Descontos e regras', active: true },
    { id: 'ap', title: 'A&P', desc: 'Achados e perdidos', active: true },
    { id: 'estoque', title: 'Estoque', desc: 'Inventário e compras', active: true },
    { id: 'team', title: 'Equipe', desc: 'Escala & Recrutamento', active: true },
    ...(canAccessClients ? [{ id: 'clientes', title: 'Clientes', desc: 'Contas do portal & suporte', active: true }] : []),
    ...(canAccessReports ? [{ id: 'relatorios', title: 'Relatórios', desc: 'DRE e exportações', active: true }] : []),
    ...(canAccessSystems ? [{ id: 'sistemas', title: 'Sistemas', desc: 'Configurações globais', active: true }] : []),
    ...(canAccessSupportDev ? [{ id: 'suporte_dev', title: 'Suporte DEV', desc: 'Console e Ferramentas', active: true }] : [])
  ];

  const getActiveGroup = () => {
    if (!activeModalConfig) return null;
    if (['checkin', 'checkout', 'retorno', 'fechamento', 'swap_locker', 'block_consumption', 'block_returns'].includes(activeModalConfig.id)) return 'operation';
    if (['team', 'clientes', 'armarios', 'cardapio', 'estoque', 'promos', 'cupons', 'ap', 'relatorios', 'sistemas', 'suporte_dev'].includes(activeModalConfig.id)) return 'tools';
    return null;
  };

  const handleQuickSwitch = (moduleId) => {
    if (!moduleId) {
      handleCloseModal();
      return;
    }
    if (moduleId === 'clientes' && !canAccessClients) return;
    if (moduleId === 'relatorios' && !canAccessReports) return;
    if (moduleId === 'sistemas' && !canAccessSystems) return;
    if (moduleId === 'suporte_dev' && !canAccessSupportDev) return;
    if (moduleId === 'fechamento' && !isShiftOpen && isDeveloper) {
      handleCloseModal();
      setShowDevOpenShift(true);
      return;
    }
    setActiveModalConfig({ id: moduleId, rect: null, tab: null });
  };

  if (isLoading && !isDeveloper) return null;

  if (!isShiftOpen && !isDeveloper) {
    return (
      <div className="w-full h-full flex items-center justify-center pointer-events-auto">
        <OpenShiftModal onSuccess={handleShiftOpened} />
      </div>
    );
  }

  const entryPrice = summary?.pricing?.entryPrice ?? 0;
  const shiftCheckoutsCount = summary?.metrics?.shiftCheckoutsCount ?? 0;
  const eligibleReturnsCount = summary?.metrics?.eligibleReturnsCount ?? 0;

  return (
    <>
      <StageReveal className="pointer-events-auto w-[min(1360px,calc(100vw-16px))] md:w-[min(1360px,calc(100vw-32px))] max-h-full overflow-y-auto no-scrollbar flex flex-col items-center gap-4 md:gap-4.5 px-3 py-4 md:px-5 md:py-5">

        <QuickNavBar activeGroup={getActiveGroup()} activeModule={activeModalConfig?.id} onSwitch={handleQuickSwitch} currentView={currentView} />

        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-6 shrink-0">
          <div onClick={(e) => handleOpenModal('checkin', e)} className="min-h-40 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative">
            <div className="flex-1 p-5 md:p-6 flex flex-col focus:outline-none relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Check-in</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-0.5 md:mt-1 leading-snug">Entrada & Abertura</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0"><ArrowUpRight size={14} strokeWidth={2.5} /></span>
              </div>

              <div className="flex-1 flex items-center justify-between w-full mt-3 md:mt-2 gap-2">
                <span className="text-[13px] font-semibold opacity-70 shrink-0">Preço atual</span>
                <span className="text-[13px] font-bold tabular tracking-tight text-right truncate">
                  {formatCurrency(entryPrice)}
                </span>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              <button type="button" onClick={(e) => handleOpenModal('swap_locker', e)} className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer">
                <span>Trocar Armário</span><Replace size={14} className="text-accent shrink-0" />
              </button>
            </div>
          </div>

          <div onClick={(e) => handleOpenModal('checkout', e)} className="min-h-40 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative">
            <div className="flex-1 p-5 md:p-6 flex flex-col focus:outline-none relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Checkout</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-0.5 md:mt-1 leading-snug">Fechamento de Conta</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0"><ArrowUpRight size={14} strokeWidth={2.5} /></span>
              </div>

              <div className="flex-1 flex items-center justify-between w-full mt-3 md:mt-2 gap-2">
                <span className="text-[13px] font-semibold opacity-70 shrink-0">Checkouts</span>
                <span className="text-[13px] font-bold tabular tracking-tight text-right">
                  {shiftCheckoutsCount} {shiftCheckoutsCount === 1 ? 'comanda' : 'comandas'}
                </span>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              <button type="button" onClick={(e) => handleOpenModal('block_consumption', e)} className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer">
                <span>Bloquear Consumo</span><Lock size={14} className="text-danger shrink-0" />
              </button>
            </div>
          </div>

          <div onClick={(e) => handleOpenModal('retorno', e)} className="min-h-40 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative">
            <div className="flex-1 p-5 md:p-6 flex flex-col focus:outline-none relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Retorno</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-0.5 md:mt-1 leading-snug">Reabertura de Comanda</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-emerald flex items-center justify-center group-hover:scale-110 transition-transform shrink-0"><RotateCcw size={14} strokeWidth={2.5} /></span>
              </div>

              <div className="flex-1 flex items-center justify-between w-full mt-3 md:mt-2 gap-2">
                <span className="text-[13px] font-semibold opacity-70 shrink-0">Retornos válidos</span>
                <span className="text-[13px] font-bold tabular tracking-tight text-right">
                  {eligibleReturnsCount} no prazo
                </span>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              <button type="button" onClick={(e) => handleOpenModal('block_returns', e)} className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer">
                <span>Bloquear Retornos</span><Lock size={14} className="text-danger shrink-0" />
              </button>
            </div>
          </div>

          <div onClick={(e) => handleOpenModal('fechamento', e)} className="min-h-40 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative">
            <div className="flex-1 p-5 md:p-6 flex flex-col focus:outline-none relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">
                    {isShiftOpen ? 'Fechar Caixa' : 'Abrir Caixa'}
                  </h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-0.5 md:mt-1 leading-snug">
                    {isShiftOpen ? 'Encerramento de Turno' : 'Opcional no modo DEV'}
                  </p>
                </div>
                <span className="w-8 h-8 rounded-full icon-amber flex items-center justify-center group-hover:scale-110 transition-transform shrink-0"><Archive size={14} strokeWidth={2.5} /></span>
              </div>

              <div className="flex-1 flex items-center justify-between w-full mt-3 md:mt-2 gap-2">
                <span className="text-[13px] font-semibold opacity-70 shrink-0">Status</span>
                <span className={`text-[13px] font-bold tabular tracking-tight text-right ${isShiftOpen ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {isShiftOpen ? `Aberto (#${shiftData.id.slice(0, 8).toUpperCase()})` : 'Fechado (DEV)'}
                </span>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              {isShiftOpen ? (
                <>
                  <button type="button" onClick={(e) => handleOpenModal('fechamento', e, 'sangria')} className="flex-1 flex items-center justify-center gap-1.5 px-4 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity border-r border-current/10 cursor-pointer">Sangria</button>
                  <button type="button" onClick={(e) => handleOpenModal('fechamento', e, 'nf')} className="flex-1 flex items-center justify-center gap-1.5 px-4 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer">Lançar NF</button>
                </>
              ) : (
                <button type="button" onClick={(e) => { e.stopPropagation(); setShowDevOpenShift(true); }} className="flex-1 flex items-center justify-center gap-1.5 px-4 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer">
                  Abrir Turno para Testes
                </button>
              )}
            </div>
          </div>
        </div>

        <SpatialCarousel modules={BASE_MODULES} onOpenModal={handleOpenModal} />
      </StageReveal>

      <div className="contents pointer-events-auto">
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

        {activeModalConfig?.id === 'checkin' && <CheckInModal unitId={unitId} originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'swap_locker' && <SwapLockerModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'block_consumption' && <BlockConsumptionModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'block_returns' && <BlockReturnsModal unitId={unitId} originRect={activeModalConfig.rect} onClose={handleCloseModal} />}

        {activeModalConfig?.id === 'checkout' && <CheckoutModal unitId={unitId} originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'retorno' && <ReturnModal unitId={unitId} originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'fechamento' && <CloseModal unitId={unitId} originRect={activeModalConfig.rect} initialTab={activeModalConfig.tab} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'team' && <TeamModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'clientes' && canAccessClients && <ClientsModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'cardapio' && <MenuModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'armarios' && <LockerManagerModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'estoque' && <StockModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'relatorios' && canAccessReports && <ReportsModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'cupons' && <VoucherModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'ap' && <LostFoundModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'sistemas' && canAccessSystems && <SystemModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
        {activeModalConfig?.id === 'suporte_dev' && canAccessSupportDev && <SupportModal originRect={activeModalConfig.rect} onClose={handleCloseModal} />}
      </div>
    </>
  );
}