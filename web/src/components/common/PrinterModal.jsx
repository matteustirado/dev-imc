import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Printer,
  Search,
  Download,
  CheckCircle2,
  AlertTriangle,
  Receipt,
  Loader2,
  RotateCcw
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { formatCurrency } from '../checkin/useCheckIn';
import {
  getSavedThermalPaperWidth,
  setSavedThermalPaperWidth,
  buildTestPageText,
  buildReceiptText,
  printThermalDocument,
  downloadTextFile
} from './thermalPrinter';

export function PrinterModal({ originRect, onClose }) {
  const { user } = useAuth();
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, {
    isOverlay: true
  });

  const [paperWidth, setPaperWidth] = useState(() => getSavedThermalPaperWidth());
  const [searchCode, setSearchCode] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [foundReceipt, setFoundReceipt] = useState(null);
  const [feedback, setFeedback] = useState('');

  const { data: printerConfig } = useQuery({
    queryKey: ['printer-config'],
    queryFn: async () => {
      const response = await api.get('/printer/config');
      return response.data;
    },
    staleTime: 60000
  });

  const handleSelectWidth = (width) => {
    setPaperWidth(setSavedThermalPaperWidth(width));
  };

  const testPageText = useMemo(() => {
    return buildTestPageText({
      company: printerConfig?.company,
      operatorName: user?.name,
      paperWidth
    });
  }, [printerConfig?.company, user?.name, paperWidth]);

  const receiptText = useMemo(() => {
    if (!foundReceipt) return '';
    return buildReceiptText(foundReceipt, paperWidth);
  }, [foundReceipt, paperWidth]);

  const activePreviewText = foundReceipt ? receiptText : testPageText;

  const showTempFeedback = (msg) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const handleSearchReceipt = async (e) => {
    e.preventDefault();
    const clean = searchCode.trim();
    if (!clean || isSearching) return;

    setIsSearching(true);
    setSearchError('');
    setFeedback('');

    try {
      const response = await api.get(`/printer/receipt/${encodeURIComponent(clean)}`);
      setFoundReceipt(response.data.receipt);
    } catch (err) {
      setFoundReceipt(null);
      setSearchError(err.response?.data?.error || 'Erro ao buscar comprovante de pagamento.');
    } finally {
      setIsSearching(false);
    }
  };

  const handlePrintTest = () => {
    printThermalDocument(testPageText, paperWidth);
    showTempFeedback(`Teste de bobina ${paperWidth}mm enviado para a impressora.`);
  };

  const handlePrintReceipt = () => {
    if (!foundReceipt) return;
    printThermalDocument(receiptText, paperWidth);
    showTempFeedback(`Comprovante #${foundReceipt.shortCode} enviado para impressão.`);
  };

  const handleDownloadActive = () => {
    if (foundReceipt) {
      downloadTextFile(receiptText, `comprovante_${foundReceipt.shortCode}.txt`);
    } else {
      downloadTextFile(testPageText, `teste_impressora_${paperWidth}mm.txt`);
    }
  };

  const pillClass = (active) =>
    `h-9 px-3.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
      active
        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
    }`;

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-120 flex items-center justify-center p-4 md:p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-5xl h-[86vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0" style={{ opacity: 0 }}>

          <div className="flex flex-wrap items-center justify-between px-6 md:px-8 py-4 border-b border-current/10 bg-current/5 shrink-0 gap-3">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={triggerClose}
                className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg md:text-xl font-bold tracking-tight leading-tight truncate">Impressora Térmica</h1>
                <p className="text-xs opacity-60 mt-0.5 truncate">Teste de impressão e segunda via de comprovantes de pagamento</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button type="button" onClick={() => handleSelectWidth(80)} className={pillClass(paperWidth === 80)}>
                Bobina 80mm
              </button>
              <button type="button" onClick={() => handleSelectWidth(58)} className={pillClass(paperWidth === 58)}>
                Bobina 58mm
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 p-6 md:p-8 overflow-y-auto lg:overflow-hidden no-scrollbar">

            <div className="flex flex-col gap-5 min-h-0 lg:overflow-y-auto no-scrollbar">

              {feedback && (
                <div className="px-4 py-3 rounded-2xl bg-success-soft border border-success/30 text-success text-xs font-bold flex items-center gap-2 shrink-0">
                  <CheckCircle2 size={15} />
                  <span>{feedback}</span>
                </div>
              )}

              <div className="surface-solid rounded-3xl p-5 border border-solid-border-strong flex flex-col gap-4 shrink-0">
                <div className="flex items-center justify-between gap-3 border-b border-solid-border pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                      <Printer size={18} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <strong className="text-sm font-bold text-ink truncate">Teste de Impressora Térmica</strong>
                      <span className="text-[11px] text-ink-muted truncate">
                        Valida largura ({paperWidth}mm), alinhamento e acentuação
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Unidade</span>
                    <strong className="text-ink truncate">{printerConfig?.company?.name || 'Carregando...'}</strong>
                  </div>
                  <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Auto-Impressão</span>
                    <strong className={printerConfig?.autoPrintEnabled ? 'text-success' : 'text-ink-muted'}>
                      {printerConfig?.autoPrintEnabled ? 'Ativada' : 'Manual'}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePrintTest}
                  className="btn-primary w-full h-11! rounded-2xl! text-xs! font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer size={16} /> Imprimir Página de Teste ({paperWidth}mm)
                </button>
              </div>

              <div className="surface-solid rounded-3xl p-5 border border-solid-border-strong flex flex-col gap-4 shrink-0">
                <div className="flex items-center justify-between gap-3 border-b border-solid-border pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                      <Receipt size={18} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <strong className="text-sm font-bold text-ink truncate">Imprimir Comprovante de Pagamento</strong>
                      <span className="text-[11px] text-ink-muted truncate">
                        Busque pelo código da comanda, D-Code ou pulseira do cliente
                      </span>
                    </div>
                  </div>

                  {foundReceipt && (
                    <button
                      type="button"
                      onClick={() => {
                        setFoundReceipt(null);
                        setSearchCode('');
                        setSearchError('');
                      }}
                      className="text-[11px] font-bold text-ink-muted hover:text-ink flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw size={12} /> Limpar
                    </button>
                  )}
                </div>

                <form onSubmit={handleSearchReceipt} className="flex items-center gap-2.5">
                  <div className="relative flex-1">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                    <input
                      type="text"
                      value={searchCode}
                      onChange={(e) => setSearchCode(e.target.value.toUpperCase())}
                      placeholder="Código do cliente / comanda..."
                      className="pos-input w-full h-11! pl-10! pr-3! rounded-xl! text-xs font-bold uppercase"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!searchCode.trim() || isSearching}
                    className="btn-primary h-11! px-5! rounded-xl! text-xs! font-bold shrink-0 cursor-pointer disabled:opacity-40 flex items-center gap-1.5"
                  >
                    {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                    Buscar
                  </button>
                </form>

                {searchError && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{searchError}</span>
                  </div>
                )}

                {foundReceipt && (
                  <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted font-semibold">Checkout</span>
                      <strong className="text-ink font-mono">#{foundReceipt.shortCode}</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted font-semibold">Cliente(s)</span>
                      <strong className="text-ink truncate max-w-56">
                        {foundReceipt.accounts.map((a) => `${a.guestName} (${a.comandaCode})`).join(', ')}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted font-semibold">Data / Hora</span>
                      <strong className="text-ink tabular-nums">
                        {new Date(foundReceipt.createdAt).toLocaleString('pt-BR')}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-solid-border">
                      <span className="text-ink-muted font-semibold">Total Pago</span>
                      <strong className="text-success text-sm font-black tabular-nums">
                        {formatCurrency(foundReceipt.total)}
                      </strong>
                    </div>
                  </div>
                )}
              </div>

            </div>

            <div className="surface-solid rounded-3xl border border-solid-border-strong flex flex-col min-h-0 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-solid-border bg-solid-panel/60 flex items-center justify-between gap-2 shrink-0">
                <div className="flex flex-col min-w-0">
                  <strong className="text-xs font-bold text-ink truncate">
                    {foundReceipt ? `Prévia · Comprovante #${foundReceipt.shortCode}` : `Prévia · Página de Teste (${paperWidth}mm)`}
                  </strong>
                  <span className="text-[10px] text-ink-muted">Formatação exata enviada à bobina</span>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-solid-card border border-solid-border text-[10px] font-bold text-ink-muted tabular-nums shrink-0">
                  {paperWidth}mm
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-5 flex justify-center bg-black/25">
                <div
                  className="bg-[#fdfaf2] text-[#111827] rounded-xl shadow-2xl p-4 h-fit border border-black/10 font-mono text-[11px] leading-[1.35] whitespace-pre overflow-x-auto"
                  style={{ width: paperWidth === 58 ? '260px' : '335px' }}
                >
                  {activePreviewText}
                </div>
              </div>

              <div className="p-4 border-t border-solid-border bg-solid-panel/60 flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadActive}
                  className="btn-secondary h-11 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer border border-solid-border-strong shrink-0"
                >
                  <Download size={15} /> Baixar .txt
                </button>
                <button
                  type="button"
                  onClick={foundReceipt ? handlePrintReceipt : handlePrintTest}
                  className="btn-primary flex-1 h-11! rounded-xl! text-xs! font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer size={15} />
                  {foundReceipt ? 'Imprimir Comprovante' : 'Imprimir Teste'}
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}