import { useState, useEffect, useCallback } from 'react';
import {
  Fingerprint,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Package,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { formatCurrency } from '../components/checkin/useCheckIn';

function getIngredientImage(item, ingredientName) {
  if (item?.ingredientImages?.[ingredientName]) {
    return item.ingredientImages[ingredientName];
  }
  const normalized = String(ingredientName || '').trim().toLowerCase();
  const matchedComp = (item?.stockComponents || []).find(
    (c) => c.imageBase64 && String(c.name || '').trim().toLowerCase() === normalized
  );
  return matchedComp?.imageBase64 || null;
}

function readAutoFullscreenFlag() {
  try {
    return new URLSearchParams(window.location.search).get('autofs') === '1';
  } catch {
    return false;
  }
}

export function CustomerDisplay({ attendantName, unitName, onExitDisplay }) {
  const [liveData, setLiveData] = useState(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [menuView, setMenuView] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const [wantsAutoFs] = useState(() => readAutoFullscreenFlag());

  const enterFullscreen = useCallback(() => {
    if (document.fullscreenElement) return;
    if (typeof document.documentElement?.requestFullscreen === 'function') {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      return;
    }
    enterFullscreen();
  }, [enterFullscreen]);

  const handleExit = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    if (window.opener) {
      try {
        window.close();
        return;
      } catch {
        // Fallback para onExitDisplay se o navegador bloquear o fechamento
      }
    }
    onExitDisplay?.();
  }, [onExitDisplay]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    if (!wantsAutoFs || document.fullscreenElement) return;
    enterFullscreen();
  }, [wantsAutoFs, enterFullscreen]);

  useEffect(() => {
    if (!onExitDisplay && !window.opener) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (detailItem) {
          setDetailItem(null);
          return;
        }
        handleExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onExitDisplay, detailItem, handleExit]);

  useEffect(() => {
    const channel = new BroadcastChannel('vortice_cfd_sync');
    channel.onmessage = (event) => {
      const type = event.data?.type;
      const payload = event.data?.payload;

      if (type === 'CLOSE_PDV') {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        try {
          window.close();
        } catch {
          // Navegador pode restringir fechamento se a aba não foi aberta por script
        }
        return;
      }

      if (type === 'CLEAR') {
        setLiveData(null);
        setMenuView(null);
        setDetailItem(null);
      } else if (type === 'SYNC') {
        setLiveData(payload);
      } else if (type === 'OPEN_MENU') {
        setMenuView(payload);
        setDetailItem(null);
      } else if (type === 'CLOSE_MENU') {
        setMenuView(null);
        setDetailItem(null);
      } else if (type === 'OPEN_MENU_DETAIL') {
        setDetailItem(payload);
      } else if (type === 'CLOSE_MENU_DETAIL') {
        setDetailItem(null);
      }
    };
    return () => channel.close();
  }, []);

  const items = liveData?.items || [];

  const modeTitle =
    liveData?.mode === 'wristband'
      ? 'Lançamento na Pulseira'
      : liveData?.mode === 'checkin'
        ? 'Check-in'
        : liveData?.mode === 'checkout'
          ? 'Checkout'
          : liveData?.mode === 'retorno'
            ? 'Retorno'
            : null;

  const hasRealGuest = Boolean(
    liveData?.guestName?.trim() &&
    liveData.guestName.trim().toLowerCase() !== 'aguardando cliente...'
  );

  const isActive = Boolean(
    menuView ||
    (liveData && (hasRealGuest || liveData.nfcLinked || items.length > 0))
  );

  const displayUnitLabel = liveData?.companyName || unitName || "Men's Club — Unidade Ipanema";
  const canExit = Boolean(onExitDisplay || window.opener);

  const renderProductDetails = (item) => {
    if (!item) return null;
    return (
      <div className="absolute inset-0 z-60 flex items-center justify-center p-8 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="w-full max-w-5xl h-[70vh] rounded-4xl shadow-2xl flex overflow-hidden relative border border-white/10 bg-black">
          {item.imageBase64 ? (
            <img src={item.imageBase64} alt={item.name} className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-white/5 text-white/20 font-black text-4xl">SEM FOTO</div>
          )}

          <div className="absolute inset-0 bg-linear-to-r from-transparent via-black/50 to-black/95 pointer-events-none z-10" />
          <div className="absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-transparent pointer-events-none z-10" />

          {item.allergyAlert && (
            <div className="absolute bottom-6 left-8 w-[45%] flex items-end gap-2 text-warning z-20 pointer-events-none">
              <AlertTriangle size={24} strokeWidth={3} className="shrink-0 mb-0.5" />
              <span className="text-[16px] font-bold leading-snug text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                {item.allergyAlert}
              </span>
            </div>
          )}

          <div className="absolute right-0 top-0 bottom-0 w-[55%] flex flex-col z-20 text-white pt-16 px-10 pb-10 overflow-y-auto no-scrollbar mask-[linear-gradient(to_bottom,transparent_0%,black_15%,black_85%,transparent_100%)]">
            <div className="py-6 flex flex-col">
              <div className="flex flex-col gap-1 mb-8 shrink-0">
                <h2 className="text-5xl font-black tracking-tight leading-none drop-shadow-lg">{item.name}</h2>
                <span className="text-3xl font-bold text-sky-400 tabular-nums drop-shadow-md mt-1">{formatCurrency(item.price)}</span>
              </div>

              {item.description && (
                <div className="mb-8 shrink-0">
                  <p className="text-[17px] font-medium leading-relaxed text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                    {item.description}
                  </p>
                </div>
              )}

              {item.ingredients && item.ingredients.length > 0 && (
                <div className="flex flex-col gap-3">
                  {item.ingredients.map((ing, idx) => {
                    const ingImage = getIngredientImage(item, ing);
                    return (
                      <div key={idx} className="flex items-center gap-4 bg-white/5 p-3 rounded-2xl border border-white/10 backdrop-blur-sm shadow-lg">
                        <div className="w-14 h-14 rounded-xl bg-black/40 border border-white/10 flex items-center justify-center shrink-0 shadow-inner overflow-hidden text-white/35">
                          {ingImage ? (
                            <img src={ingImage} alt={ing} className="w-full h-full object-cover" />
                          ) : (
                            <Package size={18} />
                          )}
                        </div>
                        <span className="text-lg font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">{ing}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full h-screen overflow-hidden relative flex flex-col p-6" data-theme="night" style={{ backgroundColor: '#050a07' }}>

      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 ease-out ${
            isActive ? 'opacity-90 scale-105' : 'opacity-100 scale-100'
          }`}
          style={{ backgroundImage: `url("/assets/bg-full-logo.webp")` }}
        />
        <div className="absolute inset-0 bg-linear-to-t from-[#030604] via-transparent to-[#030604] opacity-80" />
        <div className={`absolute inset-0 transition-colors duration-1000 ${isActive ? 'bg-black/20' : 'bg-transparent'}`} />
      </div>

      {!isActive ? (
        <div
          onClick={!isFullscreen ? enterFullscreen : undefined}
          className={`relative z-10 w-full h-full flex flex-col items-center justify-end pb-8 animate-in fade-in duration-700 ${!isFullscreen ? 'cursor-pointer' : ''}`}
        >
          <div className="absolute top-0 right-0 flex items-center gap-2">
            {!isFullscreen && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  enterFullscreen();
                }}
                className="h-11 px-4 rounded-full bg-black/45 hover:bg-white/15 border border-white/15 text-white/75 hover:text-white flex items-center gap-2 text-xs font-bold transition-colors cursor-pointer backdrop-blur-md"
                title="Ativar Tela Cheia"
                aria-label="Ativar Tela Cheia"
              >
                <Maximize2 size={15} />
                <span>Tela Cheia</span>
              </button>
            )}
            {canExit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleExit();
                }}
                className="h-11 px-4 rounded-full bg-black/45 hover:bg-white/15 border border-white/15 text-white/60 hover:text-white flex items-center gap-2 text-xs font-bold transition-colors cursor-pointer backdrop-blur-md"
                title="Sair do Modo PDV (Esc)"
                aria-label="Sair do Modo PDV"
              >
                <LogOut size={16} />
                <span>Sair do PDV</span>
              </button>
            )}
          </div>
          <div className="flex flex-col items-center gap-3">
            <span className="text-[#fef3c7]/40 text-sm font-medium tracking-widest uppercase">
              {!isFullscreen && wantsAutoFs
                ? 'Clique na tela para ativar Tela Cheia'
                : 'Terminal de Atendimento'}
            </span>
            <span className="w-12 h-px bg-[#fcd34d]/20 rounded-full" />
          </div>
        </div>
      ) : menuView ? (
        <div className="surface-glass relative z-10 w-full h-full rounded-4xl flex flex-col overflow-hidden shadow-2xl animate-in fade-in zoom-in-[0.98] duration-500">

          <header className="px-8 py-6 border-b border-white/10 bg-black/30 flex flex-wrap items-center justify-between gap-4 shrink-0">
            <div className="flex flex-col min-w-0">
              <h1 className="text-3xl font-black text-white tracking-tight truncate">Catálogo Digital</h1>
              <span className="text-[13px] font-semibold text-sky-400 mt-1 uppercase tracking-wider">{menuView.activeGroup}</span>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              {menuView.categories?.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {menuView.categories.map((cat) => (
                    <span key={cat} className={`px-4 py-2 rounded-xl text-[13px] font-bold transition-all border ${menuView.activeCategory === cat ? 'bg-white text-black border-white' : 'bg-white/5 border-white/10 text-white/50'}`}>
                      {cat}
                    </span>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 text-white/60 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title={isFullscreen ? 'Sair da Tela Cheia' : 'Ativar Tela Cheia'}
                aria-label={isFullscreen ? 'Sair da Tela Cheia' : 'Ativar Tela Cheia'}
              >
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
              {canExit && (
                <button
                  type="button"
                  onClick={handleExit}
                  className="h-10 px-3.5 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 text-white/60 hover:text-white flex items-center gap-2 text-xs font-bold transition-colors cursor-pointer shrink-0"
                  title="Sair do Modo PDV (Esc)"
                  aria-label="Sair do Modo PDV"
                >
                  <LogOut size={15} />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              )}
            </div>
          </header>

          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-7">
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6">
              {menuView.items?.map((item) => (
                <div key={item.id} className="relative rounded-3xl overflow-hidden flex flex-col aspect-video bg-white/5 border border-white/10 shadow-lg">
                  <div className="w-full h-full relative">
                    {item.imageBase64 ? (
                      <img src={item.imageBase64} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center opacity-30 font-bold text-xl text-white">IMG</div>
                    )}
                    <div className="absolute inset-0 bg-linear-to-t from-black/90 via-black/20 to-transparent pointer-events-none" />

                    {item.allergyAlert && (
                      <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-warning/95 text-white px-3 py-1.5 rounded-xl shadow-lg z-10">
                        <AlertTriangle size={14} strokeWidth={3} />
                        <span className="text-[11px] font-black uppercase tracking-wider">Alergênico</span>
                      </div>
                    )}

                    <div className="absolute bottom-5 right-5 flex flex-col items-end text-right pointer-events-none">
                      <h3 className="text-[18px] font-bold text-white leading-tight drop-shadow-md">{item.name}</h3>
                      <span className="text-[22px] font-black text-white tabular-nums drop-shadow-md mt-0.5">{formatCurrency(item.price)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <footer className="px-8 py-5 border-t border-white/10 bg-black/40 flex items-center justify-center gap-4 shrink-0">
            <span className="text-white/40 text-[13px] font-semibold tracking-wider">Deslize para ver mais opções. Para ingredientes, solicite ao atendente os detalhes.</span>
          </footer>

          {detailItem && renderProductDetails(detailItem)}

        </div>
      ) : (
        <div className="surface-glass relative z-10 w-full h-full rounded-4xl flex flex-col overflow-hidden shadow-2xl animate-in fade-in zoom-in-[0.98] duration-500">
          <header className="px-8 py-6 border-b border-white/10 bg-black/30 flex flex-wrap items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-4 min-w-0">
              {modeTitle && (
                <span className="px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-500 text-xs font-bold uppercase tracking-wider shrink-0">
                  {modeTitle}
                </span>
              )}
              <div className="flex flex-col">
                <h1 className="text-3xl font-black text-white tracking-tight truncate">
                  {liveData.guestName?.trim() || 'Aguardando cliente...'}
                </h1>
                {(liveData.comandaSubtitle || liveData.comandaCode) && (
                  <span className="text-[13px] font-semibold text-emerald-400 mt-1">
                    {liveData.comandaSubtitle || `Cód: ${liveData.comandaCode}`}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className={`flex items-center gap-2 px-4 py-2.5 rounded-full border text-xs font-semibold ${liveData.nfcLinked ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-white/5 border-white/10 text-white/50'}`}>
                {liveData.nfcLinked ? <CheckCircle2 size={16} /> : <Fingerprint size={16} />}
                <span>{liveData.nfcLinked ? 'Pulseira Vinculada' : 'Aguardando Pulseira'}</span>
              </div>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 text-white/60 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                title={isFullscreen ? 'Sair da Tela Cheia' : 'Ativar Tela Cheia'}
                aria-label={isFullscreen ? 'Sair da Tela Cheia' : 'Ativar Tela Cheia'}
              >
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
              {canExit && (
                <button
                  type="button"
                  onClick={handleExit}
                  className="h-10 px-3.5 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 text-white/60 hover:text-white flex items-center gap-2 text-xs font-bold transition-colors cursor-pointer"
                  title="Sair do Modo PDV (Esc)"
                  aria-label="Sair do Modo PDV"
                >
                  <LogOut size={15} />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              )}
            </div>
          </header>

          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-7">
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 auto-rows-max">
              {items.map((item, idx) => (
                <div key={item.uid || item.id || idx} className={`p-4.5 rounded-2xl border flex flex-col justify-between gap-3 transition-all ${item.isCanceled ? 'bg-red-500/10 border-red-500/20 text-red-300 opacity-60' : item.isDeposit ? 'bg-orange-500/10 border-orange-500/20 text-orange-300' : item.isFree ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-white/5 border-white/10 text-white'}`}>
                  <div className="flex items-start justify-between gap-2.5">
                    <span className={`text-[15px] font-semibold leading-snug line-clamp-2 ${item.isCanceled ? 'line-through' : ''}`}>
                      {item.label}
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-white/10 text-[11px] font-bold tabular shrink-0">
                      {item.qty || 1}x
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2 pt-2.5 border-t border-white/5">
                    <span className="text-[11px] font-medium opacity-50 truncate">{item.note || ''}</span>
                    <span className="text-[15px] font-bold tabular shrink-0 ml-auto">
                      {formatCurrency(item.subtotal)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <footer className="px-8 py-6 border-t border-white/10 bg-black/40 flex flex-wrap items-center justify-between gap-4 shrink-0">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-3 text-[13px] font-semibold text-white/50">
                <span className="uppercase tracking-wider text-amber-500/80">{displayUnitLabel}</span>
                <span className="w-1 h-1 rounded-full bg-white/20" />
                <span className="tabular">{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="text-[12px] font-medium text-white/40">
                Você está sendo atendido por {attendantName || 'Operador'}
              </div>
              {liveData.discountAmt > 0 && (
                <div className="mt-1">
                  <span className="px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold tabular">
                    {liveData.discountLabel}: - {formatCurrency(liveData.discountAmt)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col items-end justify-center">
              <div className="flex items-baseline gap-4">
                <span className="text-lg font-semibold text-white/60">
                  {liveData.remaining > 0 && liveData.totalPaid > 0 ? 'Falta Pagar' : liveData.change > 0 ? 'Troco a Devolver' : liveData.totalPaid > 0 ? 'Conta Paga' : 'Total a Pagar'}
                </span>
                <span className={`text-3xl font-black tabular tracking-tight ${liveData.remaining > 0 && liveData.totalPaid > 0 ? 'text-orange-400' : liveData.change > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {formatCurrency(liveData.remaining > 0 ? liveData.remaining : liveData.change > 0 ? liveData.change : liveData.grandTotal || 0)}
                </span>
              </div>

              {liveData.totalPaid > 0 && (
                <div className="flex items-center gap-3 mt-2 text-[13px] font-semibold">
                  <span className="text-white/40">Total: {formatCurrency(liveData.grandTotal)}</span>
                  <span className="text-white/20">•</span>
                  <span className="text-emerald-500/80">
                    Recebido: {formatCurrency(liveData.totalPaid)}
                  </span>
                </div>
              )}
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}
