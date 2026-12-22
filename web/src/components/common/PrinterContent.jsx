import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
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
import { getPrintBrowserId, isDirectPrintEnabled, printOperationalReceipt } from './directPrint';
import { DirectPrinterSettings } from './DirectPrinterSettings';
import { formatCurrency } from '../checkin/useCheckIn';
import {
  getSavedThermalPaperWidth,
  setSavedThermalPaperWidth,
  buildTestPageDocument,
  buildReceiptDocument,
  thermalDocumentText,
  companyLogoForPrint,
  downloadTextFile
} from './thermalPrinter';

export function PrinterContent({ compact = false }) {
  const { user } = useAuth();
  const [paperWidth, setPaperWidth] = useState(() => getSavedThermalPaperWidth());
  const [searchCode, setSearchCode] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [foundReceipt, setFoundReceipt] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [printError, setPrintError] = useState('');

  const { data: printerConfig } = useQuery({
    queryKey: ['printer-config'],
    queryFn: async () => {
      const response = await api.get('/printer/config');
      return response.data;
    },
    staleTime: 60000
  });

  const browserId = getPrintBrowserId();
  const { data: destination, isPending: isCheckingDestination, isError: destinationFailed } = useQuery({
    queryKey: ['printer-destination', user?.unitId, browserId],
    queryFn: async () => await isDirectPrintEnabled()
      ? (await api.get('/printer/direct/destination', { params: { browserId } })).data
      : { mode: 'legacy' },
    refetchInterval: 5000
  });
  const destinationText = isCheckingDestination ? 'Verificando…'
    : destinationFailed ? 'Não foi possível verificar'
    : destination?.printer?.label || (destination?.mode === 'legacy' ? 'Impressão pelo navegador' : 'Nenhuma impressora disponível');

  const handleSelectWidth = (width) => {
    setPaperWidth(setSavedThermalPaperWidth(width));
  };

  const receipt = useMemo(() => {
    if (!foundReceipt) return null;
    return buildReceiptDocument(foundReceipt, paperWidth);
  }, [foundReceipt, paperWidth]);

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

  const handlePrintTest = async () => {
    setPrintError('');
    const result = await printOperationalReceipt((targetWidth) => buildTestPageDocument({
      company:printerConfig?.company, operatorName:user?.name, paperWidth:targetWidth
    }), { logo:companyLogoForPrint(printerConfig?.company) });
    if (result.ok) showTempFeedback(result.station ? 'Encaminhado à fila: ' + result.station : 'Impressão do teste solicitada.');
    else if (!result.cancelled) setPrintError(result.message);
  };

  const handlePrintReceipt = async () => {
    if (!foundReceipt) return;
    setPrintError('');
    const result = await printOperationalReceipt((targetWidth) => buildReceiptDocument(foundReceipt, targetWidth), {
      logo:companyLogoForPrint(foundReceipt.company)
    });
    if (result.ok) showTempFeedback(result.station ? 'Encaminhado à fila: ' + result.station : 'Impressão da segunda via solicitada.');
    else if (!result.cancelled) setPrintError(result.message);
  };

  const handleDownloadActive = () => {
    if (foundReceipt) downloadTextFile(thermalDocumentText(receipt), `comprovante_${foundReceipt.shortCode}.txt`);
  };

  return (
    <div className="workspace-printer-content">
      <section className="workspace-printer-card workspace-printer-destination">
        <div className="min-w-0">
          <h2 className="workspace-printer-caption">Onde imprimir</h2>
          <p className="workspace-printer-destination-value">{destinationText}{destination?.printer?.paperWidth ? ` · ${destination.printer.paperWidth} mm` : ''}</p>
        </div>
        <div className="workspace-settings-tabs workspace-printer-widths" role="group" aria-label="Largura configurada neste navegador">
          {[80, 58].map((width) => (
            <button key={width} type="button" aria-pressed={paperWidth === width} onClick={() => handleSelectWidth(width)}>
              {width} mm
            </button>
          ))}
        </div>
      </section>
      <DirectPrinterSettings user={user} paperWidth={paperWidth} compact={compact} />

      {printError && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-xs font-semibold text-danger">{printError}</p>}
      {feedback && (
        <div role="status" className="px-4 py-3 rounded-2xl bg-success-soft border border-success/30 text-success text-xs font-bold flex items-center gap-2 shrink-0">
          <CheckCircle2 size={15} />
          <span>{feedback}</span>
        </div>
      )}

      <section className="workspace-printer-card">
        <div className="workspace-printer-row">
          <h2 className="workspace-printer-caption"><Printer size={16} aria-hidden="true" /> Impressão de teste</h2>
          <button type="button" onClick={handlePrintTest} className="btn-secondary workspace-printer-button">
            Imprimir teste
          </button>
        </div>
      </section>

      <section className="workspace-printer-card">
        <div className="workspace-printer-row">
          <h2 className="workspace-printer-caption"><Receipt size={16} aria-hidden="true" /> Segunda via</h2>
          {foundReceipt && (
            <button type="button" className="btn-secondary workspace-printer-button"
              onClick={() => { setFoundReceipt(null); setSearchCode(''); setSearchError(''); }}>
              <RotateCcw size={13} aria-hidden="true" /> Limpar
            </button>
          )}
        </div>

        <form onSubmit={handleSearchReceipt} className="workspace-printer-search">
          <div className="relative min-w-0">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value.toUpperCase())}
              placeholder="Código da comanda" aria-label="Código da comanda, D-Code ou pulseira"
              className="pos-input w-full h-11! pl-10! pr-3! rounded-xl! text-xs font-semibold"
            />
          </div>
          <button
            type="submit"
            disabled={!searchCode.trim() || isSearching}
            className="btn-primary workspace-printer-button"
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
          <div className="workspace-printer-receipt">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted font-semibold">Checkout</span>
              <strong className="text-ink font-mono">#{foundReceipt.shortCode}</strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted font-semibold">Cliente(s)</span>
              <strong className="text-ink min-w-0 truncate max-w-56">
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
        {foundReceipt && (
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={handleDownloadActive} className="voucher-secondary flex items-center gap-2">
              <Download size={15} aria-hidden="true" /> Baixar .txt
            </button>
            <button type="button" onClick={handlePrintReceipt} className="btn-primary flex items-center gap-2">
              <Printer size={15} aria-hidden="true" /> Imprimir segunda via
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
