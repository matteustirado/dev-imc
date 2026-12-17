import { useState, useRef, useEffect } from 'react';
import {
  Banknote,
  CreditCard,
  QrCode,
  MessageSquare,
  Plus,
  Trash2,
  Printer,
  Wallet,
  FileText,
  Paperclip,
  X,
  ChevronDown,
  ArrowLeft,
  Loader2,
  Clock,
  XCircle,
  CheckCircle2,
  Send
} from 'lucide-react';
import { formatCurrency } from '../checkin/useCheckIn';

function sanitizeNonNegativeDecimal(raw) {
  const normalized = String(raw ?? '').replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  if (parts.length <= 1) return normalized;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

export function CloseCanvas({ closeLogic, initialTab }) {
  const { state, actions, drags, mutations } = closeLogic;

  const [activeTab, setActiveTab] = useState(initialTab || null);
  const [tempSangria, setTempSangria] = useState('');

  const [tempNfAmount, setTempNfAmount] = useState('');
  const [tempNfReason, setTempNfReason] = useState('');
  const [tempNfFile, setTempNfFile] = useState(null);
  const [selectedReason, setSelectedReason] = useState('Material de Limpeza');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const dropdownRef = useRef(null);
  const listRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  const nfReasons = ['Material de Limpeza', 'Manutenção Extra', 'Insumos e Suprimentos', 'Serviço Avulso', 'Outros'];

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (state.showCloseConfirm || state.confirmationData) return;

        if (isDropdownOpen) {
          e.stopPropagation();
          setIsDropdownOpen(false);
          return;
        }

        if (activeTab !== null) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setActiveTab(null);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [activeTab, isDropdownOpen, state.showCloseConfirm, state.confirmationData]);

  const handleAddSangria = () => {
    if (!tempSangria || mutations.addMovementMutation.isPending) return;
    actions.addSangria(tempSangria);
    setTempSangria('');
  };

  const handleAddNf = () => {
    if (!tempNfAmount || mutations.addMovementMutation.isPending) return;
    const finalReason = selectedReason === 'Outros' ? tempNfReason : selectedReason;
    if (!finalReason.trim()) return;
    actions.addNf(tempNfAmount, finalReason, tempNfFile?.name || null);
    setTempNfAmount('');
    setTempNfReason('');
    setTempNfFile(null);
    setSelectedReason('Material de Limpeza');
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      setTempNfFile(e.target.files[0]);
    }
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.pageY - listRef.current.offsetTop;
    drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => {
    drag.current.isDown = false;
    if (listRef.current) listRef.current.style.cursor = 'auto';
  };
  const handlePointerUp = () => {
    drag.current.isDown = false;
    if (listRef.current) listRef.current.style.cursor = 'auto';
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const y = e.pageY - listRef.current.offsetTop;
    const walk = (y - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };
  const handleOptionClick = (reason, e) => {
    if (drag.current.dragged) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    setSelectedReason(reason);
    setIsDropdownOpen(false);
  };

  const renderStatusBanners = () => (
    <>
      {state.approvalFeedback && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-success-soft border border-success/35 text-success text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{state.approvalFeedback}</span>
          </div>
          <button
            type="button"
            onClick={actions.clearApprovalFeedback}
            className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {state.apiError && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-danger-soft border border-danger/35 text-danger text-xs font-bold flex items-center gap-2">
          <XCircle size={15} className="shrink-0" />
          <span>{state.apiError}</span>
        </div>
      )}
    </>
  );

  return (
    <div {...drags.canvasScrollDrag.scrollProps} className="flex flex-col min-h-0 shrink-0 lg:shrink lg:overflow-y-auto overflow-x-hidden no-scrollbar lg:pr-2 select-none cursor-grab active:cursor-grabbing relative">

      <div className="grid [grid-template-areas:'stack'] w-full items-start">

        <div
          className={`[grid-area:stack] flex flex-col gap-5 md:gap-6 w-full transition-all duration-300 ease-out ${
            activeTab !== null ? '-translate-x-8 opacity-0 pointer-events-none' : 'translate-x-0 opacity-100 z-10'
          }`}
        >
          <section className="flex flex-col gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold flex items-center gap-2"><Wallet size={16} className="text-warning" /> Contagem Física</h3>
            <p className="text-xs opacity-60 -mt-1 mb-2">Preencha com o total exato contado nas máquinas de cartão e no caixa.</p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="flex flex-col surface-solid rounded-2xl p-3 focus-within:border-success transition-all">
                <label className="text-[11px] font-bold text-success flex items-center gap-1.5 mb-2 uppercase"><QrCode size={14} /> Total PIX</label>
                <input type="text" inputMode="decimal" placeholder="0,00" value={state.counts.pix} onChange={(e) => actions.handleCountChange('pix', e.target.value)} className="w-full text-xl font-bold bg-transparent text-current outline-none tabular-nums" />
              </div>
              <div className="flex flex-col surface-solid rounded-2xl p-3 focus-within:border-sky-500 transition-all">
                <label className="text-[11px] font-bold text-sky-500 flex items-center gap-1.5 mb-2 uppercase"><CreditCard size={14} /> Total Crédito</label>
                <input type="text" inputMode="decimal" placeholder="0,00" value={state.counts.credit} onChange={(e) => actions.handleCountChange('credit', e.target.value)} className="w-full text-xl font-bold bg-transparent text-current outline-none tabular-nums" />
              </div>
              <div className="flex flex-col surface-solid rounded-2xl p-3 focus-within:border-indigo-500 transition-all">
                <label className="text-[11px] font-bold text-indigo-500 flex items-center gap-1.5 mb-2 uppercase"><CreditCard size={14} /> Total Débito</label>
                <input type="text" inputMode="decimal" placeholder="0,00" value={state.counts.debit} onChange={(e) => actions.handleCountChange('debit', e.target.value)} className="w-full text-xl font-bold bg-transparent text-current outline-none tabular-nums" />
              </div>
              <div className="flex flex-col surface-solid rounded-2xl p-3 focus-within:border-warning transition-all">
                <label className="text-[11px] font-bold text-warning flex items-center gap-1.5 mb-2 uppercase"><Banknote size={14} /> Dinheiro</label>
                <input type="text" inputMode="decimal" placeholder="0,00" value={state.counts.cash} onChange={(e) => actions.handleCountChange('cash', e.target.value)} className="w-full text-xl font-bold bg-transparent text-current outline-none tabular-nums" />
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
            <label className="text-xs font-bold flex items-center gap-2 mb-1"><MessageSquare size={14} className="opacity-60" /> Observações do Turno</label>
            <textarea
              placeholder="Justifique qualquer possível divergência de caixa, falha sistêmica ou fato relevante do turno..."
              value={state.observations}
              onChange={(e) => actions.setObservations(e.target.value)}
              className="pos-input h-24! rounded-2xl! p-4 resize-none"
            />
          </section>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0 mb-2 lg:mb-6" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setActiveTab('sangria')}
              className="flex-1 h-14 px-4 rounded-2xl bg-warning text-white hover:brightness-110 shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 text-sm font-bold cursor-pointer"
            >
              <Banknote size={18} strokeWidth={2.5} />
              <span>Sangrias do Turno ({state.sangrias.length})</span>
              {state.pendingSangriasCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-black/25 text-[11px] font-black tabular-nums">
                  +{state.pendingSangriasCount} pend.
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('nf')}
              className="flex-1 h-14 px-4 rounded-2xl bg-warning text-white hover:brightness-110 shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 text-sm font-bold cursor-pointer"
            >
              <FileText size={18} strokeWidth={2.5} />
              <span>NFs Avulsas ({state.nfs.length})</span>
              {state.pendingNfsCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-black/25 text-[11px] font-black tabular-nums">
                  +{state.pendingNfsCount} pend.
                </span>
              )}
            </button>
          </div>
        </div>

        <div
          className={`[grid-area:stack] flex flex-col w-full transition-all duration-300 ease-out ${
            activeTab === 'sangria' ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-4 mb-6 pb-5 border-b border-current/10">
            <button type="button" onClick={() => setActiveTab(null)} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0">
              <ArrowLeft size={18} />
            </button>
            <div>
              <h3 className="text-lg md:text-xl font-bold flex items-center gap-2"><Banknote size={20} className="text-warning" /> Sangrias do Turno</h3>
              <p className="text-xs opacity-60 mt-1">
                {state.isManager
                  ? 'Registre retiradas de dinheiro em espécie para o cofre geral.'
                  : 'Solicite a retirada em espécie. A sangria só entra no caixa após aprovação de um Supervisor ou Gerente online.'}
              </p>
            </div>
          </div>

          {renderStatusBanners()}

          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <input type="text" inputMode="decimal" placeholder="Valor (R$)" value={tempSangria} onChange={(e) => setTempSangria(sanitizeNonNegativeDecimal(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && handleAddSangria()} className="pos-input flex-1 h-14! rounded-2xl! text-base! font-bold tabular-nums" />
            <button type="button" onClick={handleAddSangria} disabled={!tempSangria || mutations.addMovementMutation.isPending} className="h-14 px-8 rounded-2xl bg-warning text-white font-bold text-sm hover:brightness-110 shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0">
              {mutations.addMovementMutation.isPending ? (
                <Loader2 size={18} className="animate-spin" />
              ) : state.isManager ? (
                <Plus size={18} />
              ) : (
                <Send size={16} />
              )}
              <span>{state.isManager ? 'Lançar Sangria' : 'Solicitar Sangria'}</span>
            </button>
          </div>

          {state.isLoading ? (
            <div className="py-10 flex justify-center"><Loader2 size={24} className="animate-spin text-warning" /></div>
          ) : state.sangrias.length === 0 && state.pendingSangrias.length === 0 ? (
            <div className="py-10 text-center opacity-50 text-sm font-medium border border-dashed border-current/20 rounded-2xl">Nenhuma sangria registrada neste turno.</div>
          ) : (
            <div className="flex flex-col gap-3">
              {state.pendingSangrias.map((req) => {
                const isRejected = req.status === 'REJECTED';
                return (
                  <div
                    key={req.id}
                    className={`flex flex-wrap justify-between items-center p-4 rounded-2xl gap-3 border ${
                      isRejected
                        ? 'bg-danger-soft/60 border-danger/35'
                        : 'bg-warning-soft/50 border-warning/40'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <span className={`text-xs font-bold flex items-center gap-1.5 ${isRejected ? 'text-danger' : 'text-warning'}`}>
                        {isRejected ? <XCircle size={14} /> : <Clock size={14} className="animate-pulse" />}
                        {isRejected
                          ? `Sangria recusada por ${req.decidedByName || 'Gestão'}`
                          : 'Aguardando aprovação de Supervisor / Gerente online'}
                      </span>
                      <span className="text-xs opacity-65 mt-0.5">
                        Solicitada às {req.time}{req.decisionNote ? ` · ${req.decisionNote}` : ''}
                      </span>
                    </div>
                    <span className={`text-lg font-bold tabular-nums ml-auto ${isRejected ? 'text-danger line-through opacity-75' : 'text-warning'}`}>
                      {formatCurrency(req.amount)}
                    </span>
                  </div>
                );
              })}

              {state.sangrias.map((s) => (
                <div key={s.id} className="flex flex-wrap justify-between items-center surface-solid p-4 rounded-2xl gap-3">
                  <span className="text-sm font-semibold opacity-80">Sangria registrada às {s.time}</span>
                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 ml-auto">
                    <span className="text-lg font-bold text-warning tabular-nums mr-1">{formatCurrency(s.amount)}</span>
                    <button
                      type="button"
                      onClick={() => actions.reprintSangria(s)}
                      className="h-8 px-3 rounded-full flex items-center justify-center gap-1.5 bg-current/5 text-xs font-bold opacity-75 hover:bg-accent-soft hover:text-accent hover:opacity-100 transition-colors cursor-pointer"
                      title="Reimprimir comprovante de sangria"
                    >
                      <Printer size={14} />
                      <span className="hidden sm:inline">Reimprimir</span>
                    </button>
                    {state.isManager && (
                      <button
                        type="button"
                        disabled={mutations.removeMovementMutation.isPending}
                        onClick={() => actions.removeSangria(s.id)}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-current/5 opacity-50 hover:bg-danger-soft hover:text-danger hover:opacity-100 transition-colors cursor-pointer disabled:opacity-30"
                        title="Remover sangria"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className={`[grid-area:stack] flex flex-col w-full transition-all duration-300 ease-out ${
            activeTab === 'nf' ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-4 mb-6 pb-5 border-b border-current/10">
            <button type="button" onClick={() => setActiveTab(null)} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0">
              <ArrowLeft size={18} />
            </button>
            <div>
              <h3 className="text-lg md:text-xl font-bold flex items-center gap-2"><FileText size={20} className="text-warning" /> NFs Avulsas</h3>
              <p className="text-xs opacity-60 mt-1">
                {state.isManager
                  ? 'Registre despesas e retiradas de urgência para compras pontuais.'
                  : 'Solicite a despesa avulsa. A NF só entra no caixa após aprovação de um Supervisor ou Gerente online.'}
              </p>
            </div>
          </div>

          {renderStatusBanners()}

          <div className="flex flex-col md:flex-row gap-3 mb-6">
            <input type="text" inputMode="decimal" placeholder="Valor (R$)" value={tempNfAmount} onChange={(e) => setTempNfAmount(sanitizeNonNegativeDecimal(e.target.value))} className="pos-input w-full md:w-36 h-14! rounded-2xl! text-base! font-bold tabular-nums shrink-0" />

            {selectedReason === 'Outros' ? (
              <div className="flex-1 flex gap-2 animate-in fade-in duration-200 min-w-0">
                <input type="text" placeholder="Digite o motivo da despesa..." value={tempNfReason} onChange={(e) => setTempNfReason(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAddNf()} className="pos-input flex-1 min-w-0 h-14! rounded-2xl! text-base!" />
                <button type="button" onClick={() => { setSelectedReason('Material de Limpeza'); setTempNfReason(''); }} className="w-14 h-14 rounded-2xl bg-current/5 hover:bg-current/10 flex items-center justify-center opacity-60 hover:opacity-100 transition-colors cursor-pointer shrink-0"><X size={20} /></button>
              </div>
            ) : (
              <div className="relative flex-1 min-w-0" ref={dropdownRef}>
                <button type="button" onClick={() => setIsDropdownOpen(!isDropdownOpen)} className={`w-full h-14 rounded-2xl bg-solid-card border px-5 text-base font-bold outline-none flex items-center justify-between cursor-pointer transition-colors ${isDropdownOpen ? 'border-accent bg-solid-panel' : 'border-solid-border-strong hover:border-ink/30'}`}>
                  <span className="truncate pr-2">{selectedReason}</span>
                  <ChevronDown size={18} className={`transition-transform duration-200 ${isDropdownOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
                </button>
                {isDropdownOpen && (
                  <div
                    ref={listRef}
                    onPointerDown={handlePointerDown}
                    onPointerLeave={handlePointerLeave}
                    onPointerUp={handlePointerUp}
                    onPointerMove={handlePointerMove}
                    className="dropdown-content no-scrollbar"
                  >
                    {nfReasons.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={(e) => handleOptionClick(r, e)}
                        className={`dropdown-item ${selectedReason === r ? 'active' : ''}`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="relative shrink-0 flex items-center h-14">
              <input type="file" id="nf-file" className="hidden" onChange={handleFileChange} />
              <label htmlFor="nf-file" className={`h-full px-5 rounded-2xl border flex items-center justify-center gap-2 cursor-pointer transition-colors text-sm font-bold w-full md:w-auto ${tempNfFile ? 'bg-warning-soft border-warning text-warning' : 'bg-current/5 border-current/10 hover:bg-current/10'}`}>
                <Paperclip size={16} className="shrink-0" />
                <span className="truncate max-w-30">{tempNfFile ? tempNfFile.name : 'Anexar NF'}</span>
              </label>
              {tempNfFile && (
                <button type="button" onClick={(e) => { e.stopPropagation(); setTempNfFile(null); }} className="absolute -top-2 -right-2 w-6 h-6 bg-danger hover:bg-red-500 text-white rounded-full flex items-center justify-center cursor-pointer shadow-lg transition-colors">
                  <X size={14} />
                </button>
              )}
            </div>

            <button type="button" onClick={handleAddNf} disabled={!tempNfAmount || mutations.addMovementMutation.isPending} className="h-14 px-8 rounded-2xl bg-warning text-white font-bold text-sm hover:brightness-110 shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-50">
              {mutations.addMovementMutation.isPending ? (
                <Loader2 size={18} className="animate-spin" />
              ) : state.isManager ? (
                <Plus size={18} />
              ) : (
                <Send size={16} />
              )}
              <span>{state.isManager ? 'Lançar' : 'Solicitar NF'}</span>
            </button>
          </div>

          {state.isLoading ? (
            <div className="py-10 flex justify-center"><Loader2 size={24} className="animate-spin text-warning" /></div>
          ) : state.nfs.length === 0 && state.pendingNfs.length === 0 ? (
            <div className="py-10 text-center opacity-50 text-sm font-medium border border-dashed border-current/20 rounded-2xl">Nenhuma NF avulsa registrada neste turno.</div>
          ) : (
            <div className="flex flex-col gap-3">
              {state.pendingNfs.map((req) => {
                const isRejected = req.status === 'REJECTED';
                return (
                  <div
                    key={req.id}
                    className={`flex flex-wrap justify-between items-center p-4 rounded-2xl gap-3 border ${
                      isRejected
                        ? 'bg-danger-soft/60 border-danger/35'
                        : 'bg-warning-soft/50 border-warning/40'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="text-base font-bold truncate">{req.reason}</span>
                      <span className={`text-xs font-bold flex items-center gap-1.5 mt-0.5 ${isRejected ? 'text-danger' : 'text-warning'}`}>
                        {isRejected ? <XCircle size={14} /> : <Clock size={14} className="animate-pulse" />}
                        {isRejected
                          ? `Recusada por ${req.decidedByName || 'Gestão'}`
                          : 'Aguardando aprovação de Supervisor / Gerente online'}
                      </span>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-xs font-semibold opacity-55">Solicitada às {req.time}</span>
                        {req.fileName && (
                          <span className="text-[11px] font-bold text-warning bg-warning-soft border border-warning/20 px-2 py-0.5 rounded-md flex items-center gap-1.5"><Paperclip size={11} /> {req.fileName}</span>
                        )}
                      </div>
                    </div>
                    <span className={`text-lg font-bold tabular-nums ml-auto ${isRejected ? 'text-danger line-through opacity-75' : 'text-warning'}`}>
                      {formatCurrency(req.amount)}
                    </span>
                  </div>
                );
              })}

              {state.nfs.map((nf) => (
                <div key={nf.id} className="flex flex-wrap justify-between items-center surface-solid p-4 rounded-2xl gap-3">
                  <div className="flex flex-col min-w-0">
                    <span className="text-base font-bold truncate">{nf.reason}</span>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs font-semibold opacity-50">Às {nf.time}</span>
                      {nf.fileName && (
                        <span className="text-[11px] font-bold text-warning bg-warning-soft border border-warning/20 px-2 py-0.5 rounded-md flex items-center gap-1.5"><Paperclip size={11} /> {nf.fileName}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 ml-auto">
                    <span className="text-lg font-bold text-warning tabular-nums mr-1">{formatCurrency(nf.amount)}</span>
                    <button
                      type="button"
                      onClick={() => actions.reprintNf(nf)}
                      className="h-8 px-3 rounded-full flex items-center justify-center gap-1.5 bg-current/5 text-xs font-bold opacity-75 hover:bg-accent-soft hover:text-accent hover:opacity-100 transition-colors cursor-pointer"
                      title="Reimprimir comprovante de NF avulsa"
                    >
                      <Printer size={14} />
                      <span className="hidden sm:inline">Reimprimir</span>
                    </button>
                    {state.isManager && (
                      <button
                        type="button"
                        disabled={mutations.removeMovementMutation.isPending}
                        onClick={() => actions.removeNf(nf.id)}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-current/5 opacity-50 hover:bg-danger-soft hover:text-danger hover:opacity-100 transition-colors cursor-pointer disabled:opacity-30"
                        title="Remover NF avulsa"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
