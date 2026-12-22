import { useState, useEffect, useCallback } from 'react';
import { Fingerprint, CheckCircle2, AlertTriangle, LogOut, Package } from 'lucide-react';
import { formatCurrency } from '../components/checkin/useCheckIn';
import { useScrollGrab } from '../hooks/useScrollGrab';
import {
  normalizeClientLocale,
  getClientDisplayCopy,
  translateMenuGroup
} from '../utils/clientDisplayI18n';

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

function localizeDisplayItemLabel(item, pdvCopy) {
  if (!item) return '';
  if (item.baseKind === 'entry_locker') {
    return item.lockerNumber
      ? pdvCopy.items.entryWithLocker(item.lockerNumber, item.lockerTierName)
      : pdvCopy.items.entry;
  }
  if (item.baseKind === 'entry' || item.id === 'base-entry') {
    return item.lockerNumber
      ? pdvCopy.items.entryWithLocker(item.lockerNumber, item.lockerTierName)
      : pdvCopy.items.entry;
  }
  if (item.baseKind === 'extra_24h' || item.id === 'base-entry-extra') {
    return pdvCopy.items.extra24h;
  }
  if (item.baseKind === 'return_entry' || item.id === 'ret-entry') {
    return pdvCopy.items.returnEntry;
  }
  if (item.baseKind === 'locker' || item.id === 'base-locker' || item.id === 'ret-locker') {
    if (item.lockerNumber) {
      return pdvCopy.items.lockerWithNumber(item.lockerNumber, item.lockerTierName);
    }
    if (item.lockerTierName) {
      return pdvCopy.items.lockerTierOnly(item.lockerTierName);
    }
  }
  if (item.baseKind === 'return_wristband' || item.id === 'ret-nfc') {
    return pdvCopy.items.returnWristband;
  }
  if (item.baseKind === 'wristband' || item.id === 'base-nfc') {
    return pdvCopy.items.wristband;
  }
  return item.label || '';
}

function localizeDisplayItemNote(item, pdvCopy) {
  if (!item) return '';
  if (item.noteKind === 'return_benefit') {
    return pdvCopy.notes.returnBenefit(item.returnTimeLabel || '');
  }
  if (item.noteKind === 'locker_diff') {
    return pdvCopy.notes.lockerDiff(item.oldLockerTierName || '?');
  }
  if (item.noteKind === 'locker_no_diff') {
    return pdvCopy.notes.lockerNoDiff;
  }
  if (item.noteKind === 'wristband_returned') {
    return pdvCopy.notes.wristbandReturned;
  }
  if (item.noteKind === 'removed') {
    return pdvCopy.notes.removed;
  }
  return item.note || '';
}

export function CustomerDisplay({ attendantName, unitName, onExitDisplay }) {
  const listGrab = useScrollGrab();
  const detailGrab = useScrollGrab();
  const [liveData, setLiveData] = useState(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [menuView, setMenuView] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [wantsAutoFs] = useState(() => readAutoFullscreenFlag());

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
    if (!wantsAutoFs) return;

    const tryEnterFullscreen = () => {
      if (document.fullscreenElement) return;
      if (typeof document.documentElement?.requestFullscreen === 'function') {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    };

    tryEnterFullscreen();
    const retryTimer = setTimeout(tryEnterFullscreen, 350);
    return () => clearTimeout(retryTimer);
  }, [wantsAutoFs]);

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

  const activeLocale = normalizeClientLocale(menuView?.locale || liveData?.locale);
  const pdvCopy = getClientDisplayCopy(activeLocale).pdv;
  const items = liveData?.items || [];

  const modeTitle = liveData?.mode ? (pdvCopy.modes[liveData.mode] || null) : null;

  const hasRealGuest = Boolean(
    liveData?.linkedCount > 0 ||
    (liveData?.guestName?.trim() &&
      liveData.guestName.trim().toLowerCase() !== 'aguardando cliente...')
  );

  const isActive = Boolean(
    menuView ||
    (liveData && (hasRealGuest || liveData.nfcLinked || items.length > 0))
  );

  const displayUnitLabel = liveData?.companyName || unitName || "Men's Club — Unidade Ipanema";
  const canExit = Boolean(onExitDisplay && !window.opener);

  const displayGuestTitle =
    liveData?.linkedCount > 1
      ? pdvCopy.linkedTabs(liveData.linkedCount)
      : (liveData?.guestName?.trim() || pdvCopy.waitingGuest);

  const localizedDiscountLabel = liveData?.voucherCodeOrName
    ? `${pdvCopy.voucherPrefix} (${liveData.voucherCodeOrName})`
    : liveData?.discountLabel && activeLocale === 'pt'
      ? liveData.discountLabel
      : pdvCopy.discountFallback;

  const renderProductDetails = (item) => {
    if (!item) return null;
    return (
      <div className="absolute inset-0 z-60 grid place-items-center p-3 sm:p-6 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
        <div role="dialog" aria-label={item.name} className="terminal-surface pdv-detail w-full max-w-5xl rounded-3xl overflow-hidden">
          <div className="pdv-detail-photo text-white/45">
            {item.imageBase64 ? (
              <img src={item.imageBase64} alt={item.name} />
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Package size={38} strokeWidth={1.5} />
                <span className="text-sm font-medium">{pdvCopy.noPhoto}</span>
              </div>
            )}
          </div>
          <div {...detailGrab} className="terminal-scroll overflow-y-auto px-4 py-5 sm:px-7 sm:py-7">
            <div className="flex flex-col gap-2 mb-5">
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight wrap-break-word">{item.name}</h2>
              <span className="text-xl sm:text-3xl font-semibold tabular-nums">{formatCurrency(item.price)}</span>
            </div>
            {item.allergyAlert && (
              <div className="flex items-start gap-2 mb-4 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 p-3">
                <AlertTriangle size={19} className="shrink-0 mt-0.5" />
                <p className="text-sm leading-snug font-medium">{item.allergyAlert}</p>
              </div>
            )}
            {item.description && (
              <p className="terminal-muted text-base leading-relaxed mb-5">{item.description}</p>
            )}
            {item.ingredients?.length > 0 && (
              <div className="grid gap-2">
                {item.ingredients.map((ing, idx) => {
                  const ingImage = getIngredientImage(item, ing);
                  return (
                    <div key={idx} className="terminal-card flex items-center gap-3 rounded-xl p-2.5">
                      <div className="w-11 h-11 rounded-lg bg-black/25 grid place-items-center shrink-0 overflow-hidden terminal-muted">
                        {ingImage ? <img src={ingImage} alt={ing} className="w-full h-full object-cover" /> : <Package size={17} />}
                      </div>
                      <span className="min-w-0 font-medium text-sm sm:text-base wrap-break-word">{ing}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderExit = (short = false) => canExit && (
    <button
      type="button"
      onClick={handleExit}
      className="terminal-control h-11 px-3.5 rounded-full flex items-center gap-2 text-sm font-medium cursor-pointer shrink-0"
      title={pdvCopy.exitPdv + ' (Esc)'}
      aria-label={pdvCopy.exitPdv}
    >
      <LogOut size={17} />
      <span className={short ? 'hidden sm:inline' : ''}>{short ? pdvCopy.exitShort : pdvCopy.exitPdv}</span>
    </button>
  );

  return (
    <div className="terminal-root customer-terminal pdv-root w-full overflow-hidden relative flex flex-col" data-theme="night">
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className={'absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 ease-out ' + (isActive ? 'opacity-85 scale-105 blur-sm' : 'opacity-100 scale-100')}
          style={{ backgroundImage: 'url("/assets/bg-full-logo.webp")' }}
        />
        <div className={'absolute inset-0 transition-colors duration-700 ' + (isActive ? 'bg-black/15' : 'bg-black/10')} />
      </div>

      {!isActive ? (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-end pb-8 sm:pb-12 animate-in fade-in duration-700">
          {canExit && <div className="absolute top-3 right-3 sm:top-0 sm:right-0">{renderExit()}</div>}
          <div className="terminal-surface rounded-full px-5 py-2.5 flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="terminal-muted text-sm font-medium tracking-wide">{pdvCopy.idleSubtitle}</span>
          </div>
        </div>
      ) : menuView ? (
        <div className="terminal-surface pdv-frame relative z-10 w-full h-full flex flex-col overflow-hidden animate-in fade-in zoom-in-[0.98] duration-500">
          <header className="pdv-header flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col min-w-0">
              <h1 className="text-xl sm:text-3xl font-bold tracking-tight truncate">{pdvCopy.catalogTitle}</h1>
              <span className="terminal-muted text-sm font-medium mt-0.5">{translateMenuGroup(menuView.activeGroup, activeLocale)}</span>
            </div>
            <div className="flex items-center gap-3 min-w-0 flex-wrap">
              {menuView.categories?.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {menuView.categories.map((cat) => (
                    <span key={cat} className={'px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium border ' + (menuView.activeCategory === cat ? 'bg-white/20 border-white/30 text-white' : 'bg-white/5 border-white/10 terminal-muted')}>
                      {cat}
                    </span>
                  ))}
                </div>
              )}
              {renderExit(true)}
            </div>
          </header>

          <section {...listGrab} className="terminal-scroll flex-1 overflow-y-auto p-3 sm:p-5">
            <div className="pdv-catalog">
              {menuView.items?.map((item) => (
                <article key={item.id} className="terminal-card relative rounded-2xl overflow-hidden flex flex-col">
                  <div className="relative aspect-[16/10] bg-black/25">
                    {item.imageBase64 ? (
                      <img src={item.imageBase64} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full grid place-items-center terminal-muted"><Package size={28} strokeWidth={1.5} /></div>
                    )}
                    {item.allergyAlert && (
                      <div className="absolute top-2 left-2 max-w-[calc(100%-1rem)] flex items-center gap-1.5 bg-amber-300 text-amber-950 px-2 py-1 rounded-full text-[10px] sm:text-xs font-semibold">
                        <AlertTriangle size={13} className="shrink-0" />
                        <span className="truncate">{pdvCopy.allergen}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 p-3 sm:p-4">
                    <h3 className="min-w-0 text-sm sm:text-lg font-semibold leading-tight wrap-break-word">{item.name}</h3>
                    <span className="text-sm sm:text-xl font-bold tabular-nums whitespace-nowrap ml-auto">{formatCurrency(item.price)}</span>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <footer className="pdv-footer text-center">
            <span className="terminal-muted text-xs sm:text-sm font-medium">{pdvCopy.catalogFooter}</span>
          </footer>
          {detailItem && renderProductDetails(detailItem)}
        </div>
      ) : (
        <div className="terminal-surface pdv-frame relative z-10 w-full h-full flex flex-col overflow-hidden animate-in fade-in zoom-in-[0.98] duration-500">
          <header className="pdv-header flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl sm:text-3xl font-bold tracking-tight truncate" title={displayGuestTitle}>{displayGuestTitle}</h1>
                {(liveData.comandaSubtitle || liveData.comandaCode) && (
                  <span className="text-sm terminal-muted truncate mt-0.5">
                    {liveData.comandaSubtitle || (pdvCopy.codePrefix + ': ' + liveData.comandaCode)}
                  </span>
                )}
              </div>
              {modeTitle && (
                <span className="hidden sm:inline-flex px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-medium shrink-0">{modeTitle}</span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {modeTitle && <span className="sm:hidden text-xs font-medium terminal-muted">{modeTitle}</span>}
              <div className={'flex items-center gap-2 px-3 py-2.5 rounded-full border text-xs sm:text-sm font-medium ' + (liveData.nfcLinked ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300' : 'bg-white/5 border-white/10 terminal-muted')}>
                {liveData.nfcLinked ? <CheckCircle2 size={16} className="shrink-0" /> : <Fingerprint size={16} className="shrink-0" />}
                <span>{liveData.nfcLinked ? pdvCopy.wristbandLinked : pdvCopy.wristbandWaiting}</span>
              </div>
              {renderExit(true)}
            </div>
          </header>

          <section {...listGrab} className="terminal-scroll flex-1 overflow-y-auto p-3 sm:p-5">
            <div className="pdv-grid">
              {items.map((item, idx) => (
                <article key={item.uid || item.id || idx} className={'terminal-card rounded-2xl p-3 sm:p-4 flex flex-col justify-between gap-2 ' + (item.isCanceled ? 'opacity-60 border-red-500/30' : item.isDeposit ? 'border-amber-500/30' : item.isFree ? 'border-emerald-500/30' : '')}>
                  <div className="flex items-start justify-between gap-2">
                    <span className={'min-w-0 text-sm sm:text-base font-semibold leading-snug line-clamp-2 ' + (item.isCanceled ? 'line-through text-red-300' : item.isDeposit ? 'text-amber-300' : item.isFree ? 'text-emerald-300' : '')} title={localizeDisplayItemLabel(item,pdvCopy)}>
                      {localizeDisplayItemLabel(item, pdvCopy)}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-white/10 text-xs font-semibold tabular shrink-0">{item.qty || 1}x</span>
                  </div>
                  <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1 pt-2 border-t border-white/10">
                    <span className="terminal-muted text-xs min-w-0 truncate" title={localizeDisplayItemNote(item,pdvCopy)}>{localizeDisplayItemNote(item, pdvCopy)}</span>
                    <span className="text-sm sm:text-lg font-bold tabular-nums whitespace-nowrap ml-auto">{formatCurrency(item.subtotal)}</span>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <footer className="pdv-footer flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs sm:text-sm terminal-muted">
                <span className="font-semibold">{displayUnitLabel}</span>
                <span className="w-1 h-1 rounded-full bg-white/25" />
                <span className="tabular">{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="terminal-muted text-xs">{pdvCopy.attendantLine(attendantName)}</div>
              {liveData.discountAmt > 0 && (
                <span className="text-emerald-300 text-xs sm:text-sm font-semibold tabular mt-1">{localizedDiscountLabel}: - {formatCurrency(liveData.discountAmt)}</span>
              )}
            </div>

            <div className="ml-auto flex flex-col items-end justify-center min-w-0 gap-1.5">
              <div className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-1">
                <span className="terminal-muted text-sm sm:text-base font-semibold">
                  {liveData.remaining > 0 && liveData.totalPaid > 0
                    ? pdvCopy.totalRemaining
                    : liveData.change > 0
                      ? pdvCopy.totalChange
                      : liveData.totalPaid > 0
                        ? pdvCopy.totalPaid
                        : pdvCopy.totalDue}
                </span>
                <span className={'pdv-total-value ' + (liveData.remaining > 0 && liveData.totalPaid > 0 ? 'text-amber-300' : liveData.change > 0 ? 'text-emerald-300' : 'text-white')}>
                  {formatCurrency(liveData.remaining > 0 ? liveData.remaining : liveData.change > 0 ? liveData.change : liveData.grandTotal || 0)}
                </span>
              </div>
              {liveData.totalPaid > 0 && (
                <div className="flex flex-wrap justify-end items-center gap-x-3 gap-y-1 text-xs sm:text-sm font-medium">
                  <span className="terminal-muted">{pdvCopy.summaryTotal}: {formatCurrency(liveData.grandTotal)}</span>
                  <span className="text-emerald-300">{pdvCopy.summaryReceived}: {formatCurrency(liveData.totalPaid)}</span>
                </div>
              )}
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}
