import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, ArrowRight, X, Fingerprint, Loader2, Smartphone, Ban, AtSign } from 'lucide-react';
import { api } from '../services/api';
import { ConsumptionCanvas } from '../components/consumo/ConsumptionCanvas';
import { ConsumptionCommand } from '../components/consumo/ConsumptionCommand';
import { useConsumption } from '../components/consumo/useConsumption';
import { FullMenuModal } from '../components/cardapio/FullMenuModal';
import { StageReveal } from '../components/common/StageReveal';
import { formatCurrency } from '../components/checkin/useCheckIn';

function getInitials(name) {
  const parts = String(name || 'CL').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Consumption({ unitId }) {
  const { data: shift } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => {
      const response = await api.get('/shifts/current');
      return response.data.shift;
    },
    staleTime: 15000
  });
  const consumo = useConsumption(unitId, shift?.id);
  const { state, actions } = consumo;

  const [menuInitialGroup, setMenuInitialGroup] = useState(null);
  const [menuOriginRect, setMenuOriginRect] = useState(null);
  const [isMobileCommandOpen, setIsMobileCommandOpen] = useState(false);

  const nfcReaderRef = useRef(state.nfcReader);
  nfcReaderRef.current = state.nfcReader;

  useEffect(() => {
    if (state.nfcEnabled && !state.customerTab && !state.isLookingUp) {
      nfcReaderRef.current.startScanning();
    } else {
      nfcReaderRef.current.stopScanning();
    }
  }, [state.nfcEnabled, state.customerTab, state.isLookingUp]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!state.searchComanda.trim()) return;
    actions.lookupCustomer(state.searchComanda);
  };

  const toggleNfcScan = () => {
    if (!state.nfcEnabled) return;
    if (state.nfcReader.isScanning) state.nfcReader.stopScanning();
    else state.nfcReader.startScanning();
  };

  const totalCount =
    state.processedAdditionals.reduce((sum, i) => sum + i.qty, 0) +
    state.processedConsumption.reduce((sum, i) => sum + i.qty + (i.bonusQty || 0), 0);

  return (
    <>
      <StageReveal className="w-full h-full flex flex-col pointer-events-auto max-w-6xl mx-auto px-4 md:px-6 gap-5 md:gap-6">

        <div className="surface-solid rounded-3xl p-4 shrink-0 shadow-sm border border-solid-border-strong relative min-h-22 flex flex-col justify-center gap-2">
          {state.customerTab ? (
            <div className="flex items-center justify-between w-full animate-in fade-in zoom-in-95">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 md:w-14 md:h-14 rounded-full bg-accent/20 border-2 border-accent text-accent font-black flex items-center justify-center shrink-0 text-base md:text-lg overflow-hidden">
                  {state.customerTab.clientAvatarUrl ? (
                    <img
                      src={state.customerTab.clientAvatarUrl}
                      alt={state.customerTab.guestName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    getInitials(state.customerTab.guestName)
                  )}
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[15px] md:text-lg font-bold truncate">{state.customerTab.guestName}</span>
                    {state.customerTab.clientUsername && (
                      <span className="text-xs font-bold text-accent bg-accent-soft px-2 py-0.5 rounded-full flex items-center gap-0.5 shrink-0">
                        <AtSign size={11} />
                        {state.customerTab.clientUsername}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center flex-wrap gap-2 text-[11px] md:text-[12px] font-semibold">
                    <span className="text-sky-500 tabular">Cód: {state.customerTab.comandaCode}</span>
                    {state.customerTab.lockerNumber && (
                      <span className="opacity-60">Armário #{state.customerTab.lockerNumber}</span>
                    )}
                    {state.customerTab.consumptionBlocked ? (
                      <span
                        className="text-danger flex items-center gap-1"
                        title={state.customerTab.clientBlockReason || ''}
                      >
                        <Ban size={12} />
                        {state.customerTab.clientAccountBlocked ? 'Conta Bloqueada' : 'Bloqueada'}
                      </span>
                    ) : (
                      <span className="text-success flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 bg-success rounded-full animate-pulse" />
                        Conta Ativa{state.customerTab.isVip ? ' · VIP' : ''}
                      </span>
                    )}
                    <span className="opacity-70 tabular">Total: {formatCurrency(state.customerTab.tabTotal)}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={actions.clearCustomer}
                className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-current/5 hover:bg-danger-soft hover:text-danger flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title="Limpar e ler nova pulseira"
              >
                <X size={20} />
              </button>
            </div>
          ) : state.nfcEnabled ? (
            <>
              <button
                type="button"
                onClick={toggleNfcScan}
                disabled={state.isLookingUp}
                className={`w-full min-h-14 px-4 py-2.5 rounded-2xl border-2 flex items-center justify-between gap-4 text-left transition-all cursor-pointer animate-in fade-in ${
                  state.nfcReader.isScanning || state.isLookingUp
                    ? 'bg-accent-soft/40 border-accent shadow-sm'
                    : 'bg-current/5 border-dashed border-current/20 hover:bg-current/10'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      state.nfcReader.isScanning || state.isLookingUp
                        ? 'bg-accent text-white animate-pulse'
                        : 'bg-current/10 text-ink'
                    }`}
                  >
                    {state.isLookingUp ? (
                      <Loader2 size={20} className="animate-spin" />
                    ) : state.nfcReader.isScanning && state.nfcReader.supportsWebNfc ? (
                      <Smartphone size={22} />
                    ) : (
                      <Fingerprint size={22} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <strong className={`text-sm md:text-base block truncate ${state.nfcReader.isScanning || state.isLookingUp ? 'text-accent' : ''}`}>
                      {state.isLookingUp
                        ? 'Localizando comanda...'
                        : state.nfcReader.isScanning
                          ? 'Aproxime a Pulseira NFC do Cliente'
                          : 'Ler Pulseira NFC'}
                    </strong>
                    <span className="text-xs opacity-60 block truncate">
                      {state.nfcReader.isScanning
                        ? (state.nfcReader.supportsWebNfc
                          ? 'Escutando NFC do aparelho e leitor USB...'
                          : 'Aguardando aproximação no leitor NFC-USB...')
                        : 'Clique para ativar a leitura por aproximação'}
                    </span>
                  </div>
                </div>
                <span className={`text-xs font-bold px-3.5 py-1.5 rounded-full shrink-0 ${
                  state.nfcReader.isScanning
                    ? 'bg-accent text-white'
                    : 'bg-current/10 opacity-75 border border-current/15'
                }`}>
                  {state.isLookingUp ? 'Lendo...' : state.nfcReader.isScanning ? 'Leitor Ativo' : 'Ativar Leitor'}
                </span>
              </button>

              {(state.lookupError || state.nfcReader.readerError) && (
                <span className="text-xs font-bold text-danger px-2">
                  {state.lookupError || state.nfcReader.readerError}
                </span>
              )}
            </>
          ) : (
            <>
              <form onSubmit={handleSearchSubmit} className="flex items-center w-full gap-3 animate-in fade-in">
                <div className="relative flex-1 h-12 md:h-14">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted">
                    {state.isLookingUp ? <Loader2 size={18} className="animate-spin text-accent" /> : <Search size={18} />}
                  </span>
                  <input
                    type="text"
                    value={state.searchComanda}
                    onChange={(e) => actions.setSearchComanda(e.target.value)}
                    placeholder="Buscar por comanda (UUID), @username ou nº do armário..."
                    autoFocus
                    className="pos-input h-full! pl-12! rounded-2xl! text-[14px] md:text-base! font-bold w-full"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!state.searchComanda.trim() || state.isLookingUp}
                  className="btn-primary h-12! md:h-14! px-5! rounded-2xl! text-xs! md:text-sm! font-bold shrink-0 disabled:opacity-40 cursor-pointer"
                >
                  Buscar
                </button>
              </form>

              {state.lookupError && (
                <span className="text-xs font-bold text-danger px-2">
                  {state.lookupError}
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex-1 min-h-0 relative flex lg:grid lg:grid-cols-[1fr_380px] gap-6 overflow-hidden">
          <div className="flex-1 min-h-0 h-full overflow-hidden pb-16 lg:pb-0">
            <ConsumptionCanvas
              consumo={consumo}
              onOpenFullMenu={(group, rect) => {
                setMenuInitialGroup(group || 'Bebidas');
                setMenuOriginRect(rect);
              }}
            />
          </div>
          <div className="hidden lg:flex w-full h-full min-h-0">
            <ConsumptionCommand consumo={consumo} />
          </div>
        </div>
      </StageReveal>

      <div className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-auto transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${isMobileCommandOpen ? 'translate-y-0' : 'translate-y-[calc(100%-72px)]'}`}>
        {isMobileCommandOpen && (
          <div className="fixed inset-0 bg-black/60 -z-10 animate-in fade-in duration-300" onClick={() => setIsMobileCommandOpen(false)} />
        )}
        <div className="w-full h-[85vh] flex flex-col surface-solid rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.3)]">
          <button
            type="button"
            onClick={() => setIsMobileCommandOpen(!isMobileCommandOpen)}
            className="w-full h-18 flex items-center justify-between px-6 shrink-0 border-b border-current/10 bg-current/5"
          >
            <div className="flex flex-col items-start">
              <span className="text-[11px] font-bold uppercase tracking-widest opacity-60">Comanda Aberta</span>
              <span className="text-sm font-black text-accent tabular">{formatCurrency(state.grandTotal)}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold bg-current/10 px-2 py-0.5 rounded-full tabular">{totalCount} Itens</span>
              <ArrowRight size={16} className={`transition-transform duration-300 ${isMobileCommandOpen ? '-rotate-90' : 'rotate-90'}`} />
            </div>
          </button>

          <div className="flex-1 min-h-0 w-full p-4 overflow-hidden">
            <ConsumptionCommand consumo={consumo} />
          </div>
        </div>
      </div>

      <div className="contents pointer-events-auto">
        {menuInitialGroup && (
          <FullMenuModal
            initialGroup={menuInitialGroup}
            originRect={menuOriginRect}
            onClose={() => {
              setMenuInitialGroup(null);
              setMenuOriginRect(null);
            }}
            onConfirm={(localCart) => {
              actions.mergeMenuSelection(localCart);
            }}
          />
        )}
      </div>
    </>
  );
}
