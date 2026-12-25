import { useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Ban, Lock, RotateCcw, Archive, Wallet, ShoppingCart, UserPlus, Receipt, Banknote } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { canRequestClientBlock, resolveEffectiveRole } from '../utils/rbac';
import { CheckInModal } from '../components/checkin/CheckInModal';
import { formatCurrency } from '../components/checkin/useCheckIn';
import { CheckoutModal } from '../components/checkout/CheckoutModal';
import { ClientBlockModal } from '../components/checkout/ClientBlockModal';
import { ReturnModal } from '../components/retorno/ReturnModal';
import { BlockReturnsModal } from '../components/retorno/BlockReturnsModal';
import { CloseModal } from '../components/fechamento/CloseModal';
import { MenuModal } from '../components/cardapio/MenuModal';
import { LockerManagerModal } from '../components/armarios/LockerManagerModal';
import { ConsumptionModal } from '../components/consumo/ConsumptionModal';
import { ReportsModal } from '../components/relatorios/ReportsModal';
import { VoucherModal } from '../components/vouchers/VoucherModal';
import { LostFoundModal } from '../components/ap/LostFoundModal';
import { SystemModal } from '../components/sistemas/SystemModal';
import { SupportModal } from '../components/suporte/SupportModal';
import { WorkspaceSectionMotion } from '../hooks/useSpatialMorph';
import { QuickNavBar, WORKSPACE_MODULES } from '../components/dashboard/QuickNavBar';
import { SpatialCarousel } from '../components/dashboard/SpatialCarousel';
import { OpenShiftModal } from '../components/caixa/OpenShiftModal';
import { StageReveal } from '../components/common/StageReveal';
import { useOperational } from '../components/operacional/useOperational';

const OPERATION_MODULES = new Set(['checkin', 'checkout', 'retorno', 'fechamento', 'launch_consumption', 'client_block', 'block_returns']);

function viewportStore(query) {
  return [
    (onChange) => {
      const match = window.matchMedia(query);
      match.addEventListener('change', onChange);
      return () => match.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  ];
}

const expandedDashboard = viewportStore('(min-width: 48rem)');

function OperationCard({ id, title, icon: Icon, tone, caption, value, shortcuts, onOpen }) {
  return (
    <article data-tutorial-zone={"admin-"+id} className="workspace-operation-card surface-glass-card">
      <button type="button" className="workspace-operation-main" onClick={(event) => onOpen(id, event)}>
        <span className="workspace-card-line">
          <span className="workspace-icon" data-tone={tone}><Icon size={19} aria-hidden="true" /></span>
          <ArrowUpRight className="workspace-card-arrow" size={15} aria-hidden="true" />
        </span>
        <strong>{title}</strong>
        <span className="workspace-card-stat"><span>{caption}</span><b>{value}</b></span>
      </button>
      {shortcuts.length > 0 && (
        <div className="workspace-card-shortcuts">
          {shortcuts.map(({ id: target, label, tab, icon: ShortcutIcon }) => (
            <button type="button" key={tab || target} onClick={(event) => onOpen(target, event, tab)}>
              <ShortcutIcon size={14} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

export function Dashboard({ unitId, currentView }) {
  const queryClient = useQueryClient();
  const showDesktopCards = useSyncExternalStore(...expandedDashboard);
  const { user } = useAuth();
  const effectiveRole = resolveEffectiveRole(user);
  const isDeveloper = user?.role === 'DEVELOPER';
  const showClientBlock = canRequestClientBlock(user);
  const canAdminister = ['ADMIN', 'DEVELOPER'].includes(effectiveRole);
  const showDevTools = isDeveloper && currentView === 'dev';
  const modules = WORKSPACE_MODULES.filter(({ admin }) => !admin || canAdminister);
  const [activeModal, setActiveModal] = useState(null);
  const [showDevOpenShift, setShowDevOpenShift] = useState(false);

  const { data: shiftData, refetch: refetchShift, isLoading } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => (await api.get('/shifts/current')).data.shift,
    refetchInterval: 30000
  });
  const isShiftOpen = Boolean(shiftData);
  const { data: summary } = useOperational(unitId, isShiftOpen || isDeveloper);

  const handleShiftOpened = (openedShift) => {
    if (openedShift) queryClient.setQueryData(['current-shift'], openedShift);
    setShowDevOpenShift(false);
    refetchShift();
  };
  const close = () => setActiveModal(null);

  const open = (id, event, tab = null) => {
    if (['block_returns', 'client_block'].includes(id) && !showClientBlock) return;
    if (['relatorios', 'sistemas'].includes(id) && !canAdminister) return;
    if (id === 'suporte_dev' && !showDevTools) return;
    if (id === 'fechamento' && !isShiftOpen && isDeveloper) {
      close();
      setShowDevOpenShift(true);
      return;
    }
    const anchor = event?.currentTarget?.closest('.workspace-operation-card') ?? event?.currentTarget;
    const rect = anchor?.getBoundingClientRect() ?? null;
    setActiveModal((previous) => ({
      id, rect, tab,
      motion: rect ? { anchor, openRect: rect, returnRect: rect } : { ...previous?.motion, openRect: null }
    }));
  };

  if (isLoading && !isDeveloper) return null;
  if (!isShiftOpen && !isDeveloper) {
    return <div className="grid place-items-center pointer-events-auto"><OpenShiftModal onSuccess={handleShiftOpened} /></div>;
  }

  const handleOpenModal = (id, event, tab) => {
    event.stopPropagation();
    open(id, event, tab);
  };
  const entryPrice = summary?.pricing?.entryPrice ?? 0;
  const shiftCheckoutsCount = summary?.metrics?.shiftCheckoutsCount ?? 0;
  const eligibleReturnsCount = summary?.metrics?.eligibleReturnsCount ?? 0;
  const target = activeModal?.id;
  const group = target ? OPERATION_MODULES.has(target) ? 'operation' : 'tools' : null;
  const props = { unitId, originRect: activeModal?.rect, onClose: close };
  const operations = [
    { id: 'checkin', title: 'Check-in', icon: UserPlus, tone: 'entry', caption: 'Entrada', value: formatCurrency(summary?.pricing?.entryPrice ?? 0), shortcuts: [
      { id: 'launch_consumption', label: 'Consumo', icon: ShoppingCart }
    ] },
    { id: 'checkout', title: 'Checkout', icon: ShoppingCart, tone: 'exit', caption: 'Comandas', value: summary?.metrics?.shiftCheckoutsCount ?? 0,
      shortcuts: showClientBlock ? [{ id: 'client_block', label: 'Bloquear cliente', icon: Lock }] : [] },
    { id: 'retorno', title: 'Retorno', icon: RotateCcw, tone: 'return', caption: 'Válidos', value: summary?.metrics?.eligibleReturnsCount ?? 0,
      shortcuts: showClientBlock ? [{ id: 'block_returns', label: 'Bloquear retornos', icon: Ban }] : [] },
    { id: 'fechamento', title: isShiftOpen ? 'Fechar caixa' : 'Abrir caixa', icon: Wallet, tone: 'cash', caption: 'Turno', value: isShiftOpen ? 'Aberto' : 'Fechado',
      shortcuts: isShiftOpen ? [{ id: 'fechamento', label: 'Sangria', tab: 'sangria', icon: Banknote }, { id: 'fechamento', label: 'NF', tab: 'nf', icon: Receipt }] : [] }
  ];

  return (
    <>
      <StageReveal className={showDesktopCards
        ? 'workspace-dashboard-desktop pointer-events-auto w-full max-h-full overflow-y-auto no-scrollbar flex flex-col items-center gap-4 md:gap-4.5 py-4 md:py-5'
        : 'workspace-dashboard no-scrollbar pointer-events-auto'}>
        {showDesktopCards ? (
          <div className="workspace-desktop-operations w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-6 shrink-0">
            <div data-tutorial-zone="admin-checkin" onClick={(e) => handleOpenModal('checkin', e)} className="min-h-40 lg:aspect-5/4 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative">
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
                <button type="button" onClick={(e) => handleOpenModal('launch_consumption', e)} className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer">
                  <span>Lançar consumo</span><ShoppingCart size={14} className="text-accent shrink-0" />
                </button>
              </div>
            </div>

            <div data-tutorial-zone="admin-checkout" onClick={(e) => handleOpenModal('checkout', e)} className="min-h-40 lg:aspect-5/4 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative">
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

              {showClientBlock && (
                <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
                  <button type="button" onClick={(e) => handleOpenModal('client_block', e)} className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer">
                    <span>Bloquear cliente</span><Lock size={14} className="text-danger shrink-0" />
                  </button>
                </div>
              )}
            </div>

            <div data-tutorial-zone="admin-retorno" onClick={(e) => handleOpenModal('retorno', e)} className="min-h-40 lg:aspect-5/4 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative">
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

              {showClientBlock && (
                <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
                  <button type="button" onClick={(e) => handleOpenModal('block_returns', e)} className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer">
                    <span>Bloquear retornos</span><Ban size={14} className="text-danger shrink-0" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            <div data-tutorial-zone="admin-fechamento" onClick={(e) => handleOpenModal('fechamento', e)} className="min-h-40 lg:aspect-5/4 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative">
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
        ) : (
          <section className="workspace-operations" aria-label="Operação">
            {operations.map((item) => <OperationCard key={item.id} {...item} onOpen={open} />)}
          </section>
        )}
        {showDesktopCards ? (
          <div className="workspace-desktop-carousel">
            <SpatialCarousel modules={modules.map((item) => ({ ...item, title: item.label, active: true }))} onOpenModal={open} />
          </div>
        ) : (
          <section className="workspace-tools" aria-label="Módulos do sistema">
            {modules.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" data-tutorial-zone={"module-"+id} className="workspace-tool surface-glass" onClick={(event) => open(id, event)}>
                <Icon size={21} aria-hidden="true" /><strong>{label}</strong>
              </button>
            ))}
          </section>
        )}
      </StageReveal>

      <WorkspaceSectionMotion.Provider value={activeModal?.motion ?? null}>
      <div className="workspace-module contents pointer-events-auto" data-open={Boolean(target) || undefined} data-module={target}>
        {showDevOpenShift && !isShiftOpen && (
          <div className="fixed inset-0 z-70 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md" onClick={() => setShowDevOpenShift(false)}>
            <div onClick={(event) => event.stopPropagation()} className="w-full max-w-md">
              <OpenShiftModal onSuccess={handleShiftOpened} />
            </div>
          </div>
        )}
        {target === 'checkin' && <CheckInModal {...props} />}
        {target === 'checkout' && <CheckoutModal {...props} />}
        {target === 'retorno' && <ReturnModal {...props} />}
        {target === 'fechamento' && <CloseModal {...props} initialTab={activeModal.tab} />}
        {target === 'launch_consumption' && <ConsumptionModal {...props} />}
        {target === 'client_block' && showClientBlock && <ClientBlockModal onClose={close} />}
        {target === 'block_returns' && showClientBlock && <BlockReturnsModal {...props} />}
        {target === 'armarios' && <LockerManagerModal {...props} />}
        {target === 'cardapio' && <MenuModal {...props} />}
        {target === 'cupons' && <VoucherModal onClose={close} />}
        {target === 'ap' && <LostFoundModal {...props} />}
        {target === 'relatorios' && canAdminister && <ReportsModal {...props} />}
        {target === 'sistemas' && canAdminister && <SystemModal {...props} />}
        {target === 'suporte_dev' && showDevTools && <SupportModal {...props} />}
      </div>
      </WorkspaceSectionMotion.Provider>
      <QuickNavBar activeGroup={group} activeModule={target} onSwitch={(id) => open(id)} modules={modules} />
    </>
  );
}
