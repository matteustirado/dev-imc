import { useState, useEffect, useCallback, useRef } from 'react';
import { Fingerprint, X, Loader2, Search, ArrowRightLeft, Smartphone } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useSystem } from '../sistemas/useSystem';
import { useNfcReader } from '../../hooks/useNfcReader';
import { useLockers } from './useLockers';
import { LockerMapModal } from './LockerMapModal';

export function SwapLockerModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state: systemState } = useSystem();
  const { actions, mutations } = useLockers();

  const nfcEnabled = systemState.settings?.nfcEnabled ?? true;

  const [step, setStep] = useState('WAITING');
  const [identifier, setIdentifier] = useState('');
  const [clientData, setClientData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLookup = useCallback(async (queryValue) => {
    const clean = String(queryValue || '').trim();
    if (!clean) return;

    setStep('SEARCHING');
    setErrorMsg('');

    try {
      const data = await actions.findActiveCheckIn(clean);
      setClientData(data);
      setStep('SELECTING_LOCKER');
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Comanda não encontrada.');
      setStep('WAITING');
    }
  }, [actions]);

  const nfcReader = useNfcReader({
    enabled: nfcEnabled && step === 'WAITING',
    onRead: handleLookup
  });
  const nfcReaderRef = useRef(nfcReader);
  nfcReaderRef.current = nfcReader;

  useEffect(() => {
    if (nfcEnabled && step === 'WAITING') {
      nfcReaderRef.current.startScanning();
    } else {
      nfcReaderRef.current.stopScanning();
    }
  }, [nfcEnabled, step]);

  useEffect(() => {
    const handleEsc = (e) => {
      if ((e.key === 'Escape' || e.key === 'Esc') && step !== 'SELECTING_LOCKER') {
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [step, triggerClose]);

  const handleLockerSelected = (newLocker) => {
    if (!clientData) return;

    mutations.swapLockerMutation.mutate(
      { checkInId: clientData.checkInId, newLockerId: newLocker.id },
      {
        onSuccess: () => {
          onClose();
        },
        onError: (err) => {
          setErrorMsg(err.response?.data?.error || 'Erro ao realizar a troca de armário.');
          setStep('WAITING');
        }
      }
    );
  };

  if (step === 'SELECTING_LOCKER' && clientData) {
    return (
      <LockerMapModal
        originRect={originRect}
        onClose={onClose}
        onSelectLocker={handleLockerSelected}
        subtitle={`Comanda ${clientData.comandaCode}${clientData.currentLockerNumber ? ` · Armário atual #${clientData.currentLockerNumber} (${clientData.currentLockerTier || '?'})` : ''} — Escolha o novo armário`}
      />
    );
  }

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-70 grid place-items-center p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-[calc(100vw-48px)] max-w-md rounded-4xl flex flex-col overflow-hidden shadow-2xl p-8 items-center"
      >
        <button
          type="button"
          onClick={triggerClose}
          className="absolute top-6 right-6 w-10 h-10 rounded-full bg-current/5 hover:bg-current/10 flex items-center justify-center transition-colors text-ink cursor-pointer z-10"
        >
          <X size={18} />
        </button>

        <div className="flex flex-col items-center gap-6 my-4 w-full" style={{ opacity: 0 }} ref={contentRef}>
          <div className="text-center">
            <h2 className="text-2xl font-black tracking-tight text-ink">Troca de Armário</h2>
            <p className="text-sm opacity-60 font-semibold mt-1">
              {nfcEnabled
                ? 'Aproxime a pulseira NFC do cliente no leitor'
                : 'Informe o código da comanda (UUID) ou o número do armário atual'}
            </p>
          </div>

          <button
            type="button"
            disabled={!nfcEnabled || step === 'SEARCHING'}
            onClick={() => {
              if (nfcEnabled && !nfcReader.isScanning) nfcReader.startScanning();
            }}
            className={`w-28 h-28 rounded-full border-4 flex items-center justify-center transition-all ${
              step === 'SEARCHING' || (nfcEnabled && nfcReader.isScanning)
                ? 'border-accent text-accent animate-pulse bg-accent/10'
                : 'border-accent/40 text-accent bg-accent/15'
            } ${nfcEnabled ? 'cursor-pointer' : 'cursor-default'}`}
          >
            {step === 'SEARCHING' ? (
              <Loader2 size={44} className="animate-spin" />
            ) : nfcEnabled && nfcReader.supportsWebNfc ? (
              <Smartphone size={44} strokeWidth={2} />
            ) : nfcEnabled ? (
              <Fingerprint size={48} strokeWidth={2} />
            ) : (
              <ArrowRightLeft size={42} strokeWidth={2} />
            )}
          </button>

          {nfcEnabled ? (
            <div className="w-full flex flex-col items-center gap-3">
              <span className="px-4 py-1.5 rounded-full bg-current/5 border border-current/15 text-xs font-bold text-ink-muted">
                {step === 'SEARCHING'
                  ? 'Localizando comanda...'
                  : nfcReader.isScanning
                    ? 'Aguardando leitura NFC...'
                    : 'Clique no ícone para ativar o leitor'}
              </span>

              {(errorMsg || nfcReader.readerError) && (
                <div className="w-full text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-3 py-2.5 rounded-xl text-center">
                  {errorMsg || nfcReader.readerError}
                </div>
              )}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleLookup(identifier);
              }}
              className="w-full flex flex-col gap-3"
            >
              <div className="relative w-full">
                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 opacity-40 text-ink" />
                <input
                  type="text"
                  autoFocus
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
                  placeholder="Cód. Comanda (UUID) ou nº do Armário..."
                  className="pos-input w-full h-12! rounded-2xl! pl-11! pr-4! text-sm font-semibold uppercase"
                />
              </div>

              {errorMsg && (
                <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-3 py-2.5 rounded-xl text-center">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={!identifier.trim() || step === 'SEARCHING'}
                className="btn-primary w-full h-12! rounded-2xl! text-sm font-bold disabled:opacity-50"
              >
                {step === 'SEARCHING' ? 'Buscando comanda...' : 'Localizar Comanda'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
