import { useDragToScroll } from '../hooks/useDragToScroll';
import { Search, AlertTriangle, Loader2, ChevronDown, Receipt, CheckCircle2, Gift, Ban, LogOut, AtSign } from 'lucide-react';
import { formatCurrency } from '../components/checkin/useCheckIn';
import { SelfServiceDetails } from '../components/autoatendimento/SelfServiceDetails';
import { useSelfService, SELF_SERVICE_GROUPS } from '../components/autoatendimento/useSelfService';
import { SelfServiceAuth } from '../components/autoatendimento/SelfServiceAuth';
import { SelfServiceCart } from '../components/autoatendimento/SelfServiceCart';
import { SelfServiceHistoryModal } from '../components/autoatendimento/SelfServiceHistoryModal';
import {
  normalizeClientLocale,
  getClientDisplayCopy,
  translateMenuGroup
} from '../utils/clientDisplayI18n';

function getInitials(name) {
  const parts = String(name || 'CL').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function SelfService({ unitId, onExitDisplay }) {
  const { state, actions, mutations } = useSelfService(unitId);
  const {
    isAwake,
    selfServiceEnabled,
    nfcEnabled,
    nfcReader,
    customerTab,
    isLookingUp,
    authError,
    isLoadingMenu,
    activeGroup,
    activeCategory,
    searchQuery,
    isGroupOpen,
    detailItem,
    isHistoryOpen,
    filteredItems,
    currentCategories,
    freeAllowanceMap,
    localCart,
    cartLines,
    totalItems,
    totalPrice,
    limitExceeded,
    isCommandOpen,
    orderError,
    orderConfirmation
  } = state;

  const { dragProps: menuDrag } = useDragToScroll();
  const { dragProps: categoryDrag } = useDragToScroll('x');
  const clientLocale = normalizeClientLocale(customerTab?.locale);
  const copy = getClientDisplayCopy(clientLocale).selfService;

  return (
    <div className="terminal-root customer-terminal w-full h-dvh overflow-hidden relative flex flex-col bg-neutral-950 text-white" data-theme="night">

      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 ease-out ${isAwake ? 'opacity-80 scale-105 blur-sm' : 'opacity-100 scale-100'}`}
          style={{ backgroundImage: 'url("/assets/bg-full-logo.webp")' }}
        />
        <div className="absolute inset-0 bg-black/15" />
      </div>

      {!isAwake ? (
        <div
          className="absolute inset-0 z-10 w-full h-full flex flex-col items-center justify-end pb-12 md:pb-24 px-4 text-center cursor-pointer animate-in fade-in duration-700"
          onClick={() => actions.setIsAwake(true)}
        >
          {onExitDisplay && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onExitDisplay();
              }}
              className="absolute top-6 right-6 w-12 h-12 rounded-full terminal-control hover:bg-white/15 text-white/40 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              title={copy.exitTotem}
            >
              <LogOut size={18} />
            </button>
          )}
          <div className="flex flex-col items-center gap-3 animate-pulse">
            <span className="text-white text-2xl md:text-3xl font-black tracking-widest uppercase drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]">
              {copy.wakePrompt}
            </span>
            <span className="w-24 h-1.5 bg-white/80 rounded-full shadow-[0_2px_4px_rgba(0,0,0,0.6)]" />
          </div>
        </div>
      ) : orderConfirmation ? (
        <div className="relative z-10 w-full h-full terminal-scroll overflow-y-auto flex flex-col items-center p-3 sm:p-6 animate-in fade-in duration-300">
          <div className="terminal-surface my-auto rounded-3xl p-5 md:p-10 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-emerald-500/30 text-center">
            <div className="w-24 h-24 rounded-full bg-emerald-500/20 border-2 border-emerald-500 text-emerald-400 flex items-center justify-center">
              <CheckCircle2 size={48} />
            </div>
            <div>
              <h2 className="text-3xl font-black text-white tracking-tight">{copy.orderSentTitle}</h2>
              <p className="text-white/70 mt-2 text-base">
                {copy.orderSentDesc(orderConfirmation.itemsCount)}
              </p>
            </div>
            <div className="w-full rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center justify-between">
              <span className="text-xs uppercase font-bold text-white/50">
                {copy.tabLabel} {orderConfirmation.comandaCode}
              </span>
              <span className="text-xl font-black text-emerald-400 tabular-nums">{formatCurrency(orderConfirmation.totalAmount)}</span>
            </div>
            <button
              type="button"
              onClick={actions.handleFinish}
              className="terminal-primary w-full min-h-12 rounded-xl text-base font-semibold cursor-pointer"
            >
              {copy.finishAndExit}
            </button>
          </div>
        </div>
      ) : !customerTab ? (
        <SelfServiceAuth
          selfServiceEnabled={selfServiceEnabled}
          nfcEnabled={nfcEnabled}
          nfcReader={nfcReader}
          isLookingUp={isLookingUp}
          authError={authError}
          onSubmitCode={actions.lookupCustomer}
        />
      ) : (
        <div className="relative z-10 w-full h-full flex flex-col p-2 sm:p-4 lg:p-6 animate-in fade-in duration-500 gap-2 sm:gap-4 max-w-7xl mx-auto">

          <header className="flex items-center justify-between terminal-surface rounded-2xl px-3 sm:px-6 py-2 sm:py-3 shrink-0 flex-wrap gap-2">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0 max-w-full">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/15 text-white flex items-center justify-center font-black text-lg shrink-0 overflow-hidden">
                {customerTab.clientAvatarUrl ? (
                  <img
                    src={customerTab.clientAvatarUrl}
                    alt={customerTab.guestName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getInitials(customerTab.guestName)
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center flex-wrap gap-1 sm:gap-2 min-w-0">
                  <span className="text-base sm:text-xl font-semibold truncate max-w-full">{copy.hello} {customerTab.guestName}</span>
                  {customerTab.clientUsername && (
                    <span className="text-xs text-white/70 truncate max-w-full flex items-center gap-0.5">
                      <AtSign size={11} />
                      {customerTab.clientUsername}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-3 text-xs font-medium">
                  <span className="text-white tabular">{copy.codePrefix}: {customerTab.comandaCode}</span>
                  {customerTab.isVip && (
                    <span className="text-emerald-400 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> VIP
                    </span>
                  )}
                  {customerTab.freeAllowances?.length > 0 && (
                    <span className="text-emerald-400 flex items-center gap-1">
                      <Gift size={13} /> {copy.courtesyAvailable}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 max-w-full w-full sm:w-auto">
              <button
                type="button"
                onClick={() => actions.setIsHistoryOpen(true)}
                className="terminal-control min-h-12 flex-1 px-3 sm:px-5 rounded-full text-white font-bold text-sm transition-colors cursor-pointer flex items-center gap-2"
              >
                <Receipt size={16} />
                <span className="hidden md:inline">{copy.myTab}</span>
                <span className="text-white tabular-nums">{formatCurrency(customerTab.tabTotal)}</span>
              </button>
              <button
                type="button"
                onClick={actions.handleFinish}
                className="terminal-control min-h-12 px-4 rounded-full hover:bg-danger/20 hover:text-danger text-white font-bold text-sm transition-colors cursor-pointer"
              >
                {copy.exit}
              </button>
            </div>
          </header>

          {customerTab.consumptionBlocked ? (
            <div className="flex-1 terminal-surface rounded-4xl flex flex-col items-center justify-center p-4 sm:p-10 text-center gap-4 border border-danger/30">
              <div className="w-20 h-20 rounded-3xl bg-danger/20 text-danger flex items-center justify-center">
                <Ban size={40} />
              </div>
              <h2 className="text-2xl font-black text-white">
                {customerTab.clientAccountBlocked ? copy.accountBlockedTitle : copy.consumptionBlockedTitle}
              </h2>
              <p className="text-white/60 max-w-md text-base">
                {customerTab.clientAccountBlocked ? copy.accountBlockedDesc : copy.consumptionBlockedDesc}
              </p>
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-0 terminal-surface rounded-2xl flex flex-col overflow-hidden relative">

                <div className="p-2 sm:p-4 grid grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-[auto_minmax(0,1fr)_16rem] items-center gap-2 shrink-0 border-b border-white/10">
                  <div className="relative">
                    <button type="button" aria-expanded={isGroupOpen} onClick={() => actions.setIsGroupOpen(!isGroupOpen)} className="terminal-control min-h-12 px-3 rounded-xl text-white font-semibold flex items-center gap-2 transition-all cursor-pointer">
                      <span className="text-sm sm:text-base">{translateMenuGroup(activeGroup, clientLocale)}</span>
                      <ChevronDown size={18} className={`transition-transform opacity-70 ${isGroupOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isGroupOpen && (
                      <div className="absolute top-full mt-1 left-0 min-w-full w-max max-w-[85vw] terminal-surface rounded-xl shadow-2xl flex flex-col p-2 z-50">
                        {SELF_SERVICE_GROUPS.map((group) => (
                          <button
                            key={group}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              actions.setActiveGroup(group);
                              actions.setActiveCategory('Todos');
                              actions.setIsGroupOpen(false);
                            }}
                            className={`min-h-12 px-4 py-3 text-left rounded-xl font-medium transition-colors cursor-pointer ${activeGroup === group ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/5'}`}
                          >
                            {translateMenuGroup(group, clientLocale)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div {...categoryDrag} className="terminal-scroll flex items-center gap-2 overflow-x-auto col-span-2 lg:col-span-1 row-start-2 lg:row-start-1 lg:col-start-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => { actions.setActiveCategory('Todos'); actions.setSearchQuery(''); }}
                      className={`min-h-12 px-3 rounded-xl font-semibold transition-colors whitespace-nowrap cursor-pointer ${activeCategory === 'Todos' && !searchQuery ? 'bg-white/20 text-white' : 'bg-white/5 text-white/60 hover:bg-white/10 border border-white/10'}`}
                    >
                      {copy.allCategories}
                    </button>
                    {currentCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => { actions.setActiveCategory(cat); actions.setSearchQuery(''); }}
                        className={`min-h-12 px-3 rounded-xl font-semibold transition-colors whitespace-nowrap cursor-pointer ${activeCategory === cat && !searchQuery ? 'bg-white/20 text-white' : 'bg-white/5 text-white/60 hover:bg-white/10 border border-white/10'}`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="relative min-w-0 lg:col-start-3 lg:row-start-1">
                    <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => actions.setSearchQuery(e.target.value)}
                      placeholder={copy.searchPlaceholder}
                      className="terminal-control w-full min-h-12 pl-10 pr-2 rounded-xl text-white placeholder-white/40 outline-none focus:border-white/30 transition-all font-semibold"
                    />
                  </div>
                </div>

                <div {...menuDrag} className="terminal-scroll flex-1 overflow-y-auto p-2 sm:p-4 lg:p-6">
                  {isLoadingMenu ? (
                    <div className="w-full h-full flex items-center justify-center text-accent flex-col gap-4">
                      <Loader2 size={40} className="animate-spin" />
                      <span className="font-bold">{copy.loadingMenu}</span>
                    </div>
                  ) : filteredItems.length === 0 ? (
                    <div className="w-full h-full flex items-center justify-center text-white/40 font-bold text-lg">
                      {copy.emptyCategory}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                      {filteredItems.map((item) => {
                        const qty = localCart[item.id] || 0;
                        const isSelected = qty > 0;
                        const freeRemaining = freeAllowanceMap.get(item.id) || 0;
                        const autoPromo = actions.getProductAutoPromo(item);
                        const effectivePrice = actions.getEffectivePrice(item);

                        return (
                          <div key={item.id} className="terminal-card rounded-2xl overflow-hidden flex flex-col gap-1 min-w-0">
                            <div
                              className={`group relative rounded-xl overflow-hidden flex flex-col aspect-[4/3] sm:aspect-video transition-all duration-300 bg-white/5 border ${
                                !item.isAvailable
                                  ? 'opacity-50 cursor-not-allowed border-white/10'
                                  : isSelected
                                    ? 'border-white/50 cursor-pointer'
                                    : 'border-white/10 hover:border-white/35 cursor-pointer'
                              }`}
                              onClick={() => { if (item.isAvailable && !isSelected) actions.updateQty(item.id, 1); }}
                            >
                              <div className="w-full h-full relative">
                                {item.imageBase64 ? (
                                  <img src={item.imageBase64} alt={item.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center opacity-30 font-bold text-xl text-white">IMG</div>
                                )}
                                <div className="absolute inset-0 bg-linear-to-t from-black/90 via-black/20 to-transparent pointer-events-none" />

                                {!item.isAvailable && (
                                  <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center z-20">
                                    <span className="px-3 py-1 rounded-full bg-danger text-white text-[11px] font-bold uppercase tracking-wider">
                                      {copy.soldOut}
                                    </span>
                                  </div>
                                )}

                                <div className="absolute top-2 left-2 flex flex-wrap gap-1.5 z-10">
                                  {freeRemaining > 0 && (
                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider shadow-lg flex items-center gap-1">
                                      <Gift size={11} /> {copy.courtesyBadge(freeRemaining)}
                                    </span>
                                  )}
                                  {autoPromo && (
                                    <span className="px-2.5 py-1 rounded-lg bg-warning text-white text-[10px] font-black uppercase tracking-wider shadow-lg">
                                      {autoPromo.badgeLabel || 'DOUBLE'}
                                    </span>
                                  )}
                                  {item.allergyAlert && (
                                    <span className="bg-warning/95 text-white px-2 py-1 rounded-lg shadow-lg" title={copy.allergyTitle}>
                                      <AlertTriangle size={13} strokeWidth={3} />
                                    </span>
                                  )}
                                </div>

                                <div className="absolute bottom-2 right-2 flex flex-col items-end text-right pointer-events-none max-w-[85%]">
                                  <h3 className="text-sm sm:text-base font-semibold text-white leading-tight drop-shadow-md truncate w-full">{item.name}</h3>
                                  <span className={`text-base sm:text-xl font-bold tabular-nums drop-shadow-md mt-0.5 ${freeRemaining > 0 ? 'text-emerald-400' : 'text-white'}`}>
                                    {freeRemaining > 0 ? 'R$ 0,00' : formatCurrency(effectivePrice)}
                                  </span>
                                </div>


                              </div>
                            </div>

                                {isSelected && (
                                  <div className="flex items-center justify-center gap-1 rounded-xl px-1 pb-1" onClick={(e) => e.stopPropagation()}>
                                    <button type="button" onClick={() => actions.updateQty(item.id, -1)} className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-xl transition-colors cursor-pointer">-</button>
                                    <span className="w-6 text-center text-base font-black text-white">{qty}</span>
                                    <button type="button" onClick={() => actions.updateQty(item.id, 1)} className="w-12 h-12 rounded-full terminal-control text-white flex items-center justify-center font-bold text-xl transition-colors cursor-pointer shadow-md">+</button>
                                  </div>
                                )}
                            <div className="px-2">
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); actions.setDetailItem(item); }}
                                className="min-h-12 w-full text-xs font-semibold text-white/75 hover:text-white transition-colors uppercase tracking-wider cursor-pointer"
                              >
                                {copy.viewDetails}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="h-20 sm:h-24 shrink-0 w-full" />
              </div>

              <SelfServiceCart
                locale={clientLocale}
                cartLines={cartLines}
                totalItems={totalItems}
                totalPrice={totalPrice}
                limitExceeded={limitExceeded}
                consumptionBlocked={customerTab.consumptionBlocked}
                orderError={orderError}
                isCommandOpen={isCommandOpen}
                setIsCommandOpen={actions.setIsCommandOpen}
                updateQty={actions.updateQty}
                onConfirm={actions.handleConfirmOrder}
                isSubmitting={mutations.submitOrderMutation.isPending}
              />
            </>
          )}

          {isHistoryOpen && (
            <SelfServiceHistoryModal
              locale={clientLocale}
              customerTab={customerTab}
              onClose={() => actions.setIsHistoryOpen(false)}
            />
          )}

          {detailItem && <SelfServiceDetails item={detailItem} locale={clientLocale} onClose={() => actions.setDetailItem(null)} />}
        </div>
      )}
    </div>
  );
}
