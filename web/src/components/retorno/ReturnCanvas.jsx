import { useState } from 'react';
import {
  Search,
  Fingerprint,
  Lock,
  ChevronDown,
  Clock,
  ArrowRight,
  PackagePlus,
  X,
  Plus,
  Minus,
  Loader2,
  Smartphone,
  Check,
  Ban
} from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';
import { formatReturnDeadline } from './useReturn';

export function ReturnCanvas({ retorno, onOpenLockerMap, onOpenFullMenu }) {
  const { state, actions, drags } = retorno;
  const [manualNfcInput, setManualNfcInput] = useState('');

  const toggleAccordion = (section) => actions.setExpandedSection(state.expandedSection === section ? null : section);

  const safeAdditionalSearch = (state.additionalSearch || '').trim().toLowerCase();
  const filteredAdditionals = (state.additionalCatalog || []).filter((item) =>
    item.name.toLowerCase().includes(safeAdditionalSearch)
  );

  const handleNfcCardClick = () => {
    if (!state.nfcEnabled) return;
    if (state.nfcLinked) {
      actions.unlinkWristband();
      setManualNfcInput('');
      return;
    }
    if (state.nfcReader.isScanning) {
      state.nfcReader.stopScanning();
    } else {
      state.nfcReader.startScanning();
    }
  };

  const handleManualNfcSubmit = async (e) => {
    e.preventDefault();
    if (!manualNfcInput.trim()) return;
    state.nfcReader.stopScanning();
    await actions.verifyAndLinkWristband(manualNfcInput);
    setManualNfcInput('');
  };

  if (!state.returnsEnabled) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-8 surface-solid rounded-3xl border border-solid-border-strong">
        <div className="w-14 h-14 rounded-2xl bg-warning-soft text-warning flex items-center justify-center">
          <Ban size={28} />
        </div>
        <h3 className="text-lg font-bold text-ink">Retornos Desativados</h3>
        <p className="text-xs text-ink-muted max-w-sm">
          A reabertura de comandas está desabilitada nas configurações globais de Sistemas. Ative a opção para liberar retornos.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 min-h-0 overflow-y-auto no-scrollbar pr-1">

      {!state.selectedComanda ? (
        <div className="flex flex-col gap-4 max-w-full w-full mt-2">

          <div className="flex surface-solid rounded-2xl focus-within:border-accent overflow-hidden h-14 shrink-0 transition-colors">
            <div className="px-4 flex items-center opacity-40"><Search size={20} /></div>
            <input
              type="text"
              placeholder="Buscar por nome ou código da comanda..."
              value={state.searchQuery}
              onChange={(e) => actions.setSearchQuery(e.target.value)}
              autoFocus
              className="flex-1 h-full text-base font-medium outline-none placeholder:opacity-50 pr-4 text-current bg-transparent"
            />
          </div>

          {state.isLoadingReturns ? (
            <div className="py-14 flex flex-col items-center justify-center gap-3">
              <Loader2 size={26} className="animate-spin text-accent" />
              <span className="text-xs font-semibold opacity-60">Buscando comandas dentro do prazo...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto no-scrollbar pb-4 mt-1">
              {state.filteredReturns.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => actions.handleSelectComanda(c)}
                  className="surface-solid p-4 rounded-2xl flex flex-col text-left hover:border-accent hover:bg-current/5 transition-all group cursor-pointer shadow-sm hover:shadow-md active:scale-95"
                >
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="text-sm font-bold group-hover:text-accent transition-colors truncate">{c.guestName}</span>
                      <span className="text-xs font-semibold text-sky-500 mt-0.5 truncate">Cód: {c.comandaCode}</span>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-current/5 flex items-center justify-center opacity-50 group-hover:opacity-100 group-hover:text-accent group-hover:bg-accent-soft transition-all shrink-0">
                      <ArrowRight size={14} />
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs mt-auto pt-3 border-t border-current/10">
                    <span className="opacity-60 flex items-center gap-1.5">
                      <Lock size={12} /> Anterior: {c.oldLockerTierName}
                    </span>
                    <span className="text-warning font-bold flex items-center gap-1.5">
                      <Clock size={12} /> {formatReturnDeadline(c.returnUntil)}
                    </span>
                  </div>
                </button>
              ))}
              {state.filteredReturns.length === 0 && (
                <div className="col-span-full py-12 text-center opacity-60 text-sm font-medium border border-dashed border-current/15 rounded-2xl">
                  Nenhuma comanda elegível para retorno encontrada.
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between p-4 rounded-2xl bg-current/5 border border-current/10 shrink-0">
            <div>
              <p className="text-xs font-semibold opacity-60 mb-1">Comanda Localizada</p>
              <h3 className="text-xl font-black">{state.selectedComanda.guestName}</h3>
              <p className="text-sm font-semibold text-sky-500 mt-0.5">
                Cód: {state.selectedComanda.comandaCode} · Anterior: Tam. {state.selectedComanda.oldLockerTierName}
              </p>
            </div>
            <button type="button" onClick={actions.handleClearSelection} className="text-xs font-bold opacity-60 hover:opacity-100 underline cursor-pointer transition-opacity">
              Trocar Cliente
            </button>
          </div>

          {state.nfcEnabled ? (
            <div className="flex flex-col gap-2 shrink-0">
              <button
                type="button"
                onClick={handleNfcCardClick}
                className={`w-full p-3.5 rounded-2xl border-2 flex items-center justify-between gap-4 text-left transition-all duration-300 cursor-pointer ${
                  state.nfcLinked
                    ? 'bg-success-soft border-success'
                    : state.nfcReader.isScanning
                      ? 'bg-accent-soft/40 border-accent shadow-md'
                      : 'surface-solid border-dashed border-current/20 hover:bg-current/10'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    state.nfcLinked
                      ? 'bg-success text-white shadow-md'
                      : state.nfcReader.isScanning
                        ? 'bg-accent text-white animate-pulse'
                        : 'bg-current/10'
                  }`}>
                    {state.isValidatingNfc ? (
                      <Loader2 size={20} className="animate-spin" />
                    ) : state.nfcReader.isScanning && state.nfcReader.supportsWebNfc ? (
                      <Smartphone size={22} />
                    ) : (
                      <Fingerprint size={22} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <strong className={`text-sm block truncate transition-colors ${
                      state.nfcLinked ? 'text-success' : state.nfcReader.isScanning ? 'text-accent' : ''
                    }`}>
                      {state.nfcLinked
                        ? 'Nova Pulseira NFC Vinculada'
                        : state.nfcReader.isScanning
                          ? 'Leitor NFC Ativo — Aproxime a Pulseira'
                          : 'Vincular Nova Pulseira NFC'}
                    </strong>
                    <span className="text-xs opacity-60 block truncate">
                      {state.nfcLinked
                        ? `Hash: ${state.nfcData}`
                        : state.nfcReader.isScanning
                          ? (state.nfcReader.supportsWebNfc
                            ? 'Escutando NFC do aparelho e leitor USB...'
                            : 'Aguardando leitura no leitor NFC-USB...')
                          : 'Clique para ativar a leitura via USB ou celular'}
                    </span>
                  </div>
                </div>
                <span className={`text-xs font-bold px-3 py-1 rounded-full shrink-0 transition-colors ${
                  state.nfcLinked
                    ? 'bg-success text-white shadow-sm'
                    : state.nfcReader.isScanning
                      ? 'bg-accent text-white'
                      : 'bg-current/10 opacity-70 border border-current/15'
                }`}>
                  {state.nfcLinked ? 'Desvincular' : state.nfcReader.isScanning ? 'Cancelar' : 'Ativar Leitor'}
                </span>
              </button>

              {state.nfcReader.isScanning && !state.nfcLinked && (
                <form onSubmit={handleManualNfcSubmit} className="flex items-center gap-2 px-1 animate-in fade-in slide-in-from-top-1 duration-200">
                  <input
                    type="text"
                    value={manualNfcInput}
                    onChange={(e) => setManualNfcInput(e.target.value)}
                    placeholder="Ou digite a hash / ID da pulseira manualmente..."
                    className="pos-input h-10! rounded-xl! px-3.5 text-xs font-semibold uppercase flex-1"
                  />
                  <button
                    type="submit"
                    disabled={!manualNfcInput.trim() || state.isValidatingNfc}
                    className="btn-primary h-10! px-4! rounded-xl! text-xs! shrink-0 disabled:opacity-50"
                  >
                    <Check size={14} /> Vincular ID
                  </button>
                </form>
              )}

              {(state.nfcError || state.nfcReader.readerError) && (
                <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-3.5 py-2.5 rounded-xl">
                  {state.nfcError || state.nfcReader.readerError}
                </div>
              )}
            </div>
          ) : (
            <div className="w-full p-3.5 rounded-2xl border border-current/15 bg-current/5 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-current/10 flex items-center justify-center shrink-0 opacity-60">
                  <Fingerprint size={20} />
                </div>
                <div className="min-w-0">
                  <strong className="text-sm block truncate">NFC Desativado nas Configurações</strong>
                  <span className="text-xs opacity-60 block truncate">Reabertura por código da comanda (sem cobrança de pulseira)</span>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-current/10 opacity-70 shrink-0">Modo ID</span>
            </div>
          )}

          <div className="flex flex-col surface-solid rounded-2xl overflow-hidden shrink-0">
            <div onClick={() => toggleAccordion('lockers')} className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-current/5">
              <div className="flex items-center gap-2 min-w-0">
                <Lock size={16} className="text-accent shrink-0" />
                <span className="text-sm font-semibold">Seleção de Novo Armário</span>
                {state.selectedLocker ? (
                  <span className="text-xs font-bold text-accent ml-1.5 truncate">
                    #{state.selectedLocker.number} · {state.selectedTier?.name} ({state.lockerDiff > 0 ? `+ ${formatCurrency(state.lockerDiff)}` : 'Sem custo'})
                  </span>
                ) : state.selectedTier ? (
                  <span className="text-xs opacity-70 ml-1.5 truncate">
                    Tam. {state.selectedTier.name} ({state.lockerDiff > 0 ? `+ ${formatCurrency(state.lockerDiff)}` : 'Sem custo'})
                  </span>
                ) : (
                  <span className="text-xs text-warning font-semibold ml-1.5">Obrigatório</span>
                )}
              </div>
              <ChevronDown size={16} className={`opacity-50 transition-transform shrink-0 ${state.expandedSection === 'lockers' ? 'rotate-180' : ''}`} />
            </div>

            {state.expandedSection === 'lockers' && (
              <div className="p-4 border-t border-current/10 flex flex-col gap-3.5 w-full">
                <div className="w-full flex items-center justify-between">
                  {state.selectedLocker ? (
                    <button type="button" onClick={actions.clearLockerSelection} className="text-xs text-danger font-semibold hover:underline cursor-pointer">
                      Limpar seleção (#{state.selectedLocker.number})
                    </button>
                  ) : (
                    <span className="text-[11px] opacity-60">Escolha um tamanho ou selecione o armário exato no mapa</span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => onOpenLockerMap(e.currentTarget.getBoundingClientRect())}
                    className="text-xs text-accent font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    Escolher no mapa
                  </button>
                </div>

                {state.lockerTiers.length === 0 ? (
                  <div className="py-6 text-center text-xs opacity-60 border border-dashed border-current/15 rounded-xl">
                    Nenhum tamanho de armário cadastrado na unidade.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {state.lockerTiers.map((tier) => {
                      const isSelected = state.selectedTier?.id === tier.id;
                      const isOut = tier.availableCount === 0;
                      const diff = Math.max(0, Number(tier.price || 0) - Number(state.selectedComanda.oldLockerPrice || 0));
                      const isPreviousTier = tier.id === state.selectedComanda.oldLockerTierId;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          disabled={isOut}
                          onClick={() => actions.selectLockerTier(tier.id)}
                          className={`p-3.5 rounded-2xl flex flex-col gap-1 text-left border-2 transition-all ${
                            isOut
                              ? 'bg-current/5 border-transparent opacity-40 cursor-not-allowed'
                              : isSelected
                                ? 'bg-accent/15 border-accent shadow-sm cursor-pointer'
                                : 'bg-current/10 border-transparent hover:border-current/20 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className={`text-sm font-bold ${isSelected ? '' : 'opacity-80'}`}>Tam. {tier.name}</span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${isOut ? 'bg-danger-soft text-danger' : 'bg-current/10 opacity-70'}`}>
                              {tier.availableCount} livre{tier.availableCount === 1 ? '' : 's'}
                            </span>
                          </div>
                          <span className={`text-xs font-semibold tabular ${isSelected ? 'text-accent' : diff === 0 ? 'text-success' : 'opacity-60'}`}>
                            {diff > 0 ? `+ ${formatCurrency(diff)}` : isPreviousTier ? 'Anterior · Sem custo' : 'Sem custo'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col surface-solid rounded-2xl overflow-hidden shrink-0">
            <div onClick={() => toggleAccordion('extras')} className="flex items-center justify-between px-4 py-2.5 min-h-11 cursor-pointer hover:bg-current/5">
              <div className="flex items-center gap-2">
                <PackagePlus size={15} className="text-accent" />
                <span className="text-sm font-semibold">Adicionais</span>
                {state.processedAdditionals.length > 0 && (
                  <span className="text-xs bg-accent text-white px-2 py-0.5 rounded-full ml-1.5 font-bold tabular">
                    {state.processedAdditionals.reduce((sum, i) => sum + i.qty, 0)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {state.expandedSection === 'extras' && (
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {state.showAdditionalSearch && (
                      <div className="flex items-center bg-current/5 border border-current/10 rounded-full px-3 h-7">
                        <input type="text" value={state.additionalSearch} onChange={(e) => actions.setAdditionalSearch(e.target.value)} placeholder="Buscar..." autoFocus className="bg-transparent text-xs text-current outline-none w-28" />
                        {state.additionalSearch && <button type="button" onClick={() => actions.setAdditionalSearch('')} className="opacity-60 hover:opacity-100 ml-1 cursor-pointer"><X size={12} /></button>}
                      </div>
                    )}
                    <button type="button" onClick={() => actions.setShowAdditionalSearch(!state.showAdditionalSearch)} className={`w-7 h-7 rounded-full flex items-center justify-center border cursor-pointer ${state.showAdditionalSearch ? 'bg-accent border-accent text-white' : 'bg-current/5 border-current/10 opacity-80 hover:bg-current/10'}`}>
                      <Search size={13} />
                    </button>
                  </div>
                )}
                <ChevronDown size={16} className={`opacity-50 transition-transform ${state.expandedSection === 'extras' ? 'rotate-180' : ''}`} />
              </div>
            </div>

            {state.expandedSection === 'extras' && (
              <div className="py-4 border-t border-current/10 flex flex-col gap-3.5 relative w-full">
                <div className="px-4 w-full flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => onOpenFullMenu('Adicionais', e.currentTarget.getBoundingClientRect())}
                    className="text-xs text-accent font-semibold hover:underline cursor-pointer"
                  >
                    Escolher no cardápio
                  </button>
                </div>

                {filteredAdditionals.length === 0 ? (
                  <div className="mx-4 py-6 text-center text-xs opacity-60 border border-dashed border-current/15 rounded-xl">
                    Nenhum adicional disponível no cardápio.
                  </div>
                ) : (
                  <div className="relative w-full">
                    <div {...drags.additionalsDrag.scrollProps} className="flex flex-nowrap gap-3 overflow-x-auto no-scrollbar select-none cursor-grab active:cursor-grabbing pl-4 pr-12 pb-1">
                      {filteredAdditionals.map((item) => {
                        const qty = state.additionalQuantities[item.id] || 0;
                        return (
                          <div key={item.id} onClick={() => actions.updateAdditionalQty(item.id, 1)} className={`relative shrink-0 w-48 h-28 p-3.5 rounded-2xl flex flex-col justify-between items-end text-right border-2 cursor-pointer overflow-hidden transition-all ${qty > 0 ? 'bg-accent/15 border-accent shadow-sm' : 'bg-current/10 border-transparent hover:border-current/20'}`}>
                            {item.imageBase64 && (
                              <>
                                <img src={item.imageBase64} alt={item.name} className="absolute inset-0 w-full h-full object-cover pointer-events-none" />
                                <div className="absolute inset-0 bg-linear-to-l from-black/85 via-black/55 to-black/20 pointer-events-none" />
                              </>
                            )}
                            <div className="relative z-10 min-h-7 flex items-center justify-end">
                              {qty > 0 && (
                                <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 bg-white border border-slate-200 shadow-xl rounded-full px-2 py-1 text-slate-800 animate-in zoom-in-95 duration-200">
                                  <button type="button" onClick={() => actions.updateAdditionalQty(item.id, -1)} className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer text-slate-500 hover:text-slate-800 transition-colors"><Minus size={12} strokeWidth={3} /></button>
                                  <span className="text-[13px] font-black tabular min-w-5 text-center text-slate-900">{qty}</span>
                                  <button type="button" onClick={() => actions.updateAdditionalQty(item.id, 1)} className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer text-slate-500 hover:text-slate-800 transition-colors"><Plus size={12} strokeWidth={3} /></button>
                                </div>
                              )}
                            </div>
                            <div className="relative z-10 flex flex-col items-end max-w-full">
                              <strong className={`block text-sm truncate max-w-full ${item.imageBase64 ? 'text-white' : ''}`}>{item.name}</strong>
                              <span className="text-xs text-accent font-semibold tabular">+ {formatCurrency(item.price)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {drags.additionalsDrag.canScrollRight && (
                      <div aria-hidden="true" className="pointer-events-none absolute top-0 right-0 bottom-0 w-16 z-20 backdrop-blur-sm bg-linear-to-l from-solid via-solid/35 to-transparent" style={{ WebkitMaskImage: 'linear-gradient(to left, black 45%, transparent 100%)', maskImage: 'linear-gradient(to left, black 45%, transparent 100%)' }} />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}