import { useState, useRef, useEffect, useId } from 'react';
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
  const { state, actions, mutations } = closeLogic;

  const [activeTab, setActiveTab] = useState(initialTab || null);
  const [tempSangria, setTempSangria] = useState('');

  const [tempNfAmount, setTempNfAmount] = useState('');
  const [tempNfReason, setTempNfReason] = useState('');
  const [tempNfFile, setTempNfFile] = useState(null);
  const [selectedReason, setSelectedReason] = useState('Material de Limpeza');
  const fieldId = useId();
  const canvasRef = useRef(null);
  const fileRef = useRef(null);
  const previousTab = useRef(activeTab);

  const nfReasons = ['Material de Limpeza', 'Manutenção Extra', 'Insumos e Suprimentos', 'Serviço Avulso', 'Outros'];

  useEffect(() => {
    if (previousTab.current === activeTab) return;
    previousTab.current = activeTab;
    const canvas = canvasRef.current;
    const scrollArea = canvas?.closest('.close-scroll');
    if (scrollArea) scrollArea.scrollTop = 0;
    const body = canvas?.closest('.close-body');
    if (body) body.scrollTop = 0;
    Array.from(canvas?.querySelectorAll('[data-panel-heading]') || []).find((heading) => heading.getClientRects().length)?.focus({ preventScroll: true });
  }, [activeTab]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (state.showCloseConfirm || state.confirmationData) return;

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
  }, [activeTab, state.showCloseConfirm, state.confirmationData]);

  const handleAddSangria = () => {
    if (!tempSangria || mutations.addMovementMutation.isPending) return;
    actions.addSangria(tempSangria);
    setTempSangria('');
  };

  const clearSelectedFile = () => {
    setTempNfFile(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleAddNf = () => {
    if (!tempNfAmount || mutations.addMovementMutation.isPending) return;
    const finalReason = selectedReason === 'Outros' ? tempNfReason : selectedReason;
    if (!finalReason.trim()) return;
    actions.addNf(tempNfAmount, finalReason, tempNfFile?.name || null);
    setTempNfAmount('');
    setTempNfReason('');
    clearSelectedFile();
    setSelectedReason('Material de Limpeza');
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      setTempNfFile(e.target.files[0]);
    }
  };

  const renderStatusBanners = () => (
    <>
      {state.approvalFeedback && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-success-soft border border-success/35 text-ink text-sm font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{state.approvalFeedback}</span>
          </div>
          <button
            type="button"
            aria-label="Dispensar aviso"
            onClick={actions.clearApprovalFeedback}
            className="size-11 grid place-items-center rounded-full opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {state.apiError && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-danger-soft border border-danger/35 text-ink text-sm font-semibold flex items-center gap-2">
          <XCircle size={15} className="shrink-0" />
          <span>{state.apiError}</span>
        </div>
      )}
    </>
  );

  return (
    <div ref={canvasRef} data-close-subpanel={activeTab !== null} className="min-w-0">

      <div className="w-full min-w-0">

        <div
          className={activeTab === null ? 'flex min-w-0 flex-col gap-4 sm:gap-6' : 'hidden'}
        >
          <section className="flex flex-col gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
            <h2 data-panel-heading tabIndex={-1} className="text-base font-bold flex items-center gap-2"><Wallet size={16} className="text-work-muted" /> Contagem Física</h2>

            <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-3">
              <div className="close-count-card flex min-w-0 flex-col rounded-2xl p-3" onClick={(e) => { if (e.target.tagName !== 'INPUT') e.currentTarget.querySelector('input')?.focus(); }}>
                <label htmlFor={`${fieldId}-cash`} className="text-xs font-bold text-ink flex items-center gap-1.5 mb-2 uppercase"><Banknote size={14} /> Dinheiro</label>
                <input id={`${fieldId}-cash`} type="text" inputMode="decimal" placeholder="0,00" value={state.counts.cash} onChange={(e) => actions.handleCountChange('cash', e.target.value)} className="pos-input close-count-input w-full min-w-0 font-bold tabular-nums" />
              </div>
              <div className="close-count-card flex min-w-0 flex-col rounded-2xl p-3" onClick={(e) => { if (e.target.tagName !== 'INPUT') e.currentTarget.querySelector('input')?.focus(); }}>
                <label htmlFor={`${fieldId}-debit`} className="text-xs font-bold text-ink flex items-center gap-1.5 mb-2 uppercase"><CreditCard size={14} /> Total Débito</label>
                <input id={`${fieldId}-debit`} type="text" inputMode="decimal" placeholder="0,00" value={state.counts.debit} onChange={(e) => actions.handleCountChange('debit', e.target.value)} className="pos-input close-count-input w-full min-w-0 font-bold tabular-nums" />
              </div>
              <div className="close-count-card flex min-w-0 flex-col rounded-2xl p-3" onClick={(e) => { if (e.target.tagName !== 'INPUT') e.currentTarget.querySelector('input')?.focus(); }}>
                <label htmlFor={`${fieldId}-credit`} className="text-xs font-bold text-ink flex items-center gap-1.5 mb-2 uppercase"><CreditCard size={14} /> Total Crédito</label>
                <input id={`${fieldId}-credit`} type="text" inputMode="decimal" placeholder="0,00" value={state.counts.credit} onChange={(e) => actions.handleCountChange('credit', e.target.value)} className="pos-input close-count-input w-full min-w-0 font-bold tabular-nums" />
              </div>
              <div className="close-count-card flex min-w-0 flex-col rounded-2xl p-3" onClick={(e) => { if (e.target.tagName !== 'INPUT') e.currentTarget.querySelector('input')?.focus(); }}>
                <label htmlFor={`${fieldId}-pix`} className="text-xs font-bold text-ink flex items-center gap-1.5 mb-2 uppercase"><QrCode size={14} /> Total PIX</label>
                <input id={`${fieldId}-pix`} type="text" inputMode="decimal" placeholder="0,00" value={state.counts.pix} onChange={(e) => actions.handleCountChange('pix', e.target.value)} className="pos-input close-count-input w-full min-w-0 font-bold tabular-nums" />
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
            <label htmlFor={`${fieldId}-notes`} className="text-sm font-bold flex items-center gap-2 mb-1"><MessageSquare size={14} className="opacity-60" /> Observações do Turno</label>
            <textarea
              id={`${fieldId}-notes`}
              placeholder="Justifique qualquer possível divergência de caixa, falha sistêmica ou fato relevante do turno..."
              value={state.observations}
              onChange={(e) => actions.setObservations(e.target.value)}
              className="pos-input h-24! rounded-2xl! p-4 resize-none"
            />
          </section>

          <div className="close-movement-actions mb-2 lg:mb-6" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setActiveTab('sangria')}
              className="btn-secondary close-secondary flex-none sm:flex-1 min-h-12! h-12! rounded-2xl! text-sm!"
            >
              <Banknote size={18} strokeWidth={2.5} />
              <span>Sangrias</span>
              {state.pendingSangriasCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-current/10 text-[11px] font-black tabular-nums">
                  +{state.pendingSangriasCount} pend.
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('nf')}
              className="btn-secondary close-secondary flex-none sm:flex-1 min-h-12! h-12! rounded-2xl! text-sm!"
            >
              <FileText size={18} strokeWidth={2.5} />
              <span>NFs</span>
              {state.pendingNfsCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-current/10 text-[11px] font-black tabular-nums">
                  +{state.pendingNfsCount} pend.
                </span>
              )}
            </button>
          </div>
        </div>

        <div
          className={activeTab === 'sangria' ? 'flex min-w-0 flex-col' : 'hidden'}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-4 mb-6 pb-5 border-b border-current/10">
            <button type="button" onClick={() => setActiveTab(null)} aria-label="Voltar à contagem física" className="btn-secondary close-secondary size-11! p-0! shrink-0">
              <ArrowLeft size={18} />
            </button>
            <div>
              <h2 data-panel-heading tabIndex={-1} className="text-lg md:text-xl font-bold flex items-center gap-2"><Banknote size={20} className="text-work-muted" /> Sangrias do Turno</h2>
              <p className="text-xs text-work-muted mt-1">
                {state.isManager
                  ? 'Registre retiradas de dinheiro em espécie para o cofre geral.'
                  : 'Solicite a retirada em espécie. A sangria só entra no caixa após aprovação de um Supervisor ou Gerente online.'}
              </p>
            </div>
          </div>

          {renderStatusBanners()}

          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <input type="text" inputMode="decimal" placeholder="Valor (R$)" aria-label="Valor da sangria em reais" value={tempSangria} onChange={(e) => setTempSangria(sanitizeNonNegativeDecimal(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && handleAddSangria()} className="pos-input flex-1 h-12! rounded-2xl! text-base! font-bold tabular-nums" />
            <button type="button" onClick={handleAddSangria} disabled={!tempSangria || mutations.addMovementMutation.isPending} className="btn-primary close-primary h-12! px-6! rounded-2xl! shrink-0 disabled:opacity-50 disabled:cursor-not-allowed">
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
            <div className="py-10 flex justify-center"><Loader2 size={24} className="animate-spin text-work-muted" /></div>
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
                      <span className={`text-xs font-bold flex items-center gap-1.5 ${isRejected ? 'text-danger' : 'text-warning-strong'}`}>
                        {isRejected ? <XCircle size={14} /> : <Clock size={14} className="animate-pulse" />}
                        {isRejected
                          ? `Sangria recusada por ${req.decidedByName || 'Gestão'}`
                          : 'Aguardando aprovação de Supervisor / Gerente online'}
                      </span>
                      <span className="text-xs opacity-65 mt-0.5">
                        Solicitada às {req.time}{req.decisionNote ? ` · ${req.decisionNote}` : ''}
                      </span>
                    </div>
                    <span className={`text-lg font-bold tabular-nums ml-auto ${isRejected ? 'text-danger line-through opacity-75' : 'text-warning-strong'}`}>
                      {formatCurrency(req.amount)}
                    </span>
                  </div>
                );
              })}

              {state.sangrias.map((s) => (
                <div key={s.id} className="flex flex-wrap justify-between items-center surface-solid p-4 rounded-2xl gap-3">
                  <span className="text-sm font-semibold opacity-80">Sangria registrada às {s.time}</span>
                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 ml-auto">
                    <span className="text-lg font-bold text-ink tabular-nums">{formatCurrency(s.amount)}</span>
                    <button
                      type="button"
                      onClick={() => actions.reprintSangria(s)}
                      className="h-11 px-3 rounded-full flex items-center justify-center gap-1.5 bg-current/5 text-xs font-bold opacity-75 hover:bg-accent-soft hover:text-accent hover:opacity-100 transition-colors cursor-pointer"
                      aria-label="Reimprimir comprovante de sangria"
                    >
                      <Printer size={14} />
                      <span className="hidden sm:inline">Reimprimir</span>
                    </button>
                    {state.isManager && (
                      <button
                        type="button"
                        disabled={mutations.removeMovementMutation.isPending}
                        onClick={() => actions.removeSangria(s.id)}
                        className="size-11 rounded-full flex items-center justify-center bg-current/5 opacity-50 hover:bg-danger-soft hover:text-danger hover:opacity-100 transition-colors cursor-pointer disabled:opacity-30"
                        aria-label="Remover sangria"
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
          className={activeTab === 'nf' ? 'flex min-w-0 flex-col' : 'hidden'}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-4 mb-6 pb-5 border-b border-current/10">
            <button type="button" onClick={() => setActiveTab(null)} aria-label="Voltar à contagem física" className="btn-secondary close-secondary size-11! p-0! shrink-0">
              <ArrowLeft size={18} />
            </button>
            <div>
              <h2 data-panel-heading tabIndex={-1} className="text-lg md:text-xl font-bold flex items-center gap-2"><FileText size={20} className="text-work-muted" /> NFs Avulsas</h2>
              <p className="text-xs text-work-muted mt-1">
                {state.isManager
                  ? 'Registre despesas e retiradas de urgência para compras pontuais.'
                  : 'Solicite a despesa avulsa. A NF só entra no caixa após aprovação de um Supervisor ou Gerente online.'}
              </p>
            </div>
          </div>

          {renderStatusBanners()}

          <div className="flex flex-col gap-3 mb-6">
            <input type="text" inputMode="decimal" placeholder="Valor (R$)" aria-label="Valor da nota em reais" value={tempNfAmount} onChange={(e) => setTempNfAmount(sanitizeNonNegativeDecimal(e.target.value))} className="pos-input w-full h-12! rounded-2xl! text-base! font-bold tabular-nums shrink-0" />

            {selectedReason === 'Outros' ? (
              <div className="flex-1 flex gap-2 animate-in fade-in duration-200 min-w-0">
                <input type="text" placeholder="Digite o motivo da despesa..." aria-label="Motivo da despesa" value={tempNfReason} onChange={(e) => setTempNfReason(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAddNf()} className="pos-input flex-1 min-w-0 h-12! rounded-2xl! text-base!" />
                <button type="button" aria-label="Voltar aos motivos predefinidos" onClick={() => { setSelectedReason('Material de Limpeza'); setTempNfReason(''); }} className="w-14 h-14 rounded-2xl bg-current/5 hover:bg-current/10 flex items-center justify-center opacity-60 hover:opacity-100 transition-colors cursor-pointer shrink-0"><X size={20} /></button>
              </div>
            ) : (
              <select
                aria-label="Motivo da despesa"
                value={selectedReason}
                onChange={(e) => setSelectedReason(e.target.value)}
                className="pos-input flex-1 min-w-0 h-12! rounded-2xl! text-base!"
              >
                {nfReasons.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
              </select>
            )}

            <div className="relative shrink-0 flex items-center h-14">
              <input type="file" ref={fileRef} id={`${fieldId}-nf-file`} className="sr-only" onChange={handleFileChange} />
              <label htmlFor={`${fieldId}-nf-file`} className={`h-full px-5 rounded-2xl border flex items-center justify-center gap-2 cursor-pointer transition-colors text-sm font-bold w-full md:w-auto ${tempNfFile ? 'bg-accent-soft border-solid-border-strong text-ink' : 'bg-current/5 border-current/10 hover:bg-current/10'}`}>
                <Paperclip size={16} className="shrink-0" />
                <span className="truncate max-w-30">{tempNfFile ? tempNfFile.name : 'Anexar NF'}</span>
              </label>
              {tempNfFile && (
                <button type="button" aria-label="Remover anexo" onClick={clearSelectedFile} className="absolute -top-2 -right-2 w-6 h-6 bg-danger hover:bg-red-500 text-white rounded-full flex items-center justify-center cursor-pointer shadow-lg transition-colors">
                  <X size={14} />
                </button>
              )}
            </div>

            <button type="button" onClick={handleAddNf} disabled={!tempNfAmount || mutations.addMovementMutation.isPending} className="btn-primary close-primary h-12! px-6! rounded-2xl! shrink-0 disabled:opacity-50 disabled:cursor-not-allowed">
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
            <div className="py-10 flex justify-center"><Loader2 size={24} className="animate-spin text-work-muted" /></div>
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
                      <span className="text-base font-bold wrap-anywhere">{req.reason}</span>
                      <span className={`text-xs font-bold flex items-center gap-1.5 mt-0.5 ${isRejected ? 'text-danger' : 'text-warning-strong'}`}>
                        {isRejected ? <XCircle size={14} /> : <Clock size={14} className="animate-pulse" />}
                        {isRejected
                          ? `Recusada por ${req.decidedByName || 'Gestão'}`
                          : 'Aguardando aprovação de Supervisor / Gerente online'}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-xs font-semibold opacity-55">Solicitada às {req.time}</span>
                        {req.fileName && (
                          <span className="text-xs font-bold text-ink bg-warning-soft border border-warning/20 px-2 py-0.5 rounded-md flex items-center gap-1.5 wrap-anywhere min-w-0 max-w-full"><Paperclip size={11} /> {req.fileName}</span>
                        )}
                      </div>
                    </div>
                    <span className={`text-lg font-bold tabular-nums ml-auto ${isRejected ? 'text-danger line-through opacity-75' : 'text-warning-strong'}`}>
                      {formatCurrency(req.amount)}
                    </span>
                  </div>
                );
              })}

              {state.nfs.map((nf) => (
                <div key={nf.id} className="flex flex-wrap justify-between items-center surface-solid p-4 rounded-2xl gap-3">
                  <div className="flex flex-col min-w-0">
                    <span className="text-base font-bold wrap-anywhere">{nf.reason}</span>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="text-xs font-semibold opacity-50">Às {nf.time}</span>
                      {nf.fileName && (
                        <span className="text-xs font-bold text-ink bg-warning-soft border border-warning/20 px-2 py-0.5 rounded-md flex items-center gap-1.5 wrap-anywhere min-w-0 max-w-full"><Paperclip size={11} /> {nf.fileName}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 ml-auto">
                    <span className="text-lg font-bold text-ink tabular-nums">{formatCurrency(nf.amount)}</span>
                    <button
                      type="button"
                      onClick={() => actions.reprintNf(nf)}
                      className="h-11 px-3 rounded-full flex items-center justify-center gap-1.5 bg-current/5 text-xs font-bold opacity-75 hover:bg-accent-soft hover:text-accent hover:opacity-100 transition-colors cursor-pointer"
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
                        className="size-11 rounded-full flex items-center justify-center bg-current/5 opacity-50 hover:bg-danger-soft hover:text-danger hover:opacity-100 transition-colors cursor-pointer disabled:opacity-30"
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
