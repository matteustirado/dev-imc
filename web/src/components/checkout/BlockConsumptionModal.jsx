import { useState, useEffect, useCallback, useRef } from 'react';
import { Fingerprint, X, Loader2, AlertCircle, Search, Lock, Smartphone } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useSystem } from '../sistemas/useSystem';
import { useNfcReader } from '../../hooks/useNfcReader';

export function BlockConsumptionModal({ originRect, onClose }) {
  const queryClient = useQueryClient();
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state: systemState } = useSystem();
  const nfcEnabled = systemState.settings?.nfcEnabled ?? true;

  const [step, setStep] = useState('WAITING');
  const [identifier, setIdentifier] = useState('');
  const [clientData, setClientData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLookup = useCallback(async (rawQuery) => {
    const clean = String(rawQuery || '').trim();
    if (!clean) return;

    setStep('SEARCHING');
    setErrorMsg('');

    try {
      const res = await api.get(`/consumption/tab/${encodeURIComponent(clean)}`);
      setClientData({
        checkInId: res.data.checkInId,
        name: res.data.guestName,
        code: res.data.comandaCode,
        isBlocked: Boolean(res.data.consumptionBlocked)
      });
      setStep('CONFIRM');
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Comanda aberta não encontrada.');
      setStep('WAITING');
    }
  }, []);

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
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [triggerClose]);

  const toggleBlockMutation = useMutation({
    mutationFn: async (checkInId) => {
      const res = await api.patch(`/checkout/block-consumption/${checkInId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['active-checkins'] });
      triggerClose();
    },
    onError: (err) => {
      setErrorMsg(err.response?.data?.error || 'Erro ao alterar bloqueio.');
    }
  });

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-70 grid place-items-center p-4 sm:p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-[calc(100vw-32px)] max-w-md rounded-4xl flex flex-col shadow-2xl p-6"
      >
        <button
          type="button"
          onClick={triggerClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-current/5 hover:bg-current/10 flex items-center justify-center transition-colors text-ink cursor-pointer z-10"
        >
          <X size={16} />
        </button>

        <div className="flex flex-col items-center justify-center w-full h-full" style={{ opacity: 0 }} ref={contentRef}>

          {step !== 'CONFIRM' ? (
            <div className="flex flex-col items-center gap-5 w-full my-2">
              <div className="text-center">
                <h2 className="text-xl font-black tracking-tight text-ink">Controle de Consumo</h2>
                <p className="text-[13px] opacity-60 font-semibold mt-0.5">
                  {nfcEnabled
                    ? 'Aproxime a pulseira NFC do cliente no leitor'
                    : 'Informe o código da comanda (UUID), @username ou nº do armário'}
                </p>
              </div>

              <button
                type="button"
                disabled={!nfcEnabled || step === 'SEARCHING'}
                onClick={() => {
                  if (nfcEnabled && !nfcReader.isScanning) nfcReader.startScanning();
                }}
                className={`w-24 h-24 rounded-full border-4 flex items-center justify-center transition-all ${
                  step === 'SEARCHING' || (nfcEnabled && nfcReader.isScanning)
                    ? 'border-accent text-accent animate-pulse bg-accent/10'
                    : 'border-accent/40 text-accent bg-accent/15'
                } ${nfcEnabled ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {step === 'SEARCHING' ? (
                  <Loader2 size={36} className="animate-spin" />
                ) : nfcEnabled && nfcReader.supportsWebNfc ? (
                  <Smartphone size={40} strokeWidth={2} />
                ) : nfcEnabled ? (
                  <Fingerprint size={42} strokeWidth={2} />
                ) : (
                  <Lock size={36} strokeWidth={2} />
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
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Cód. Comanda, @username ou Armário..."
                      className="pos-input w-full h-12! rounded-2xl! pl-11! pr-4! text-sm font-semibold"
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
                    className="btn-primary w-full h-11! rounded-xl! text-sm font-bold disabled:opacity-50"
                  >
                    {step === 'SEARCHING' ? 'Buscando...' : 'Localizar Comanda'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center w-full gap-4 mt-1">

              <div className="text-center w-full px-2">
                <h2 className="text-lg font-black tracking-tight text-ink leading-tight line-clamp-2">{clientData.name}</h2>
                <p className="text-xs opacity-60 font-semibold mt-0.5">Comanda: {clientData.code}</p>
              </div>

              <div className={`w-full p-4 rounded-xl flex items-start text-left gap-3 border ${clientData.isBlocked ? 'bg-warning-soft border-warning/30 text-warning-strong' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'}`}>
                <AlertCircle size={20} className="shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-bold leading-tight">
                    {clientData.isBlocked ? 'Comanda BLOQUEADA.' : 'Comanda LIBERADA.'}
                  </span>
                  <span className="text-[11.5px] opacity-90 font-medium leading-snug">
                    {clientData.isBlocked
                      ? 'Desbloquear consumo no bar e autoatendimento?'
                      : 'Bloquear novos pedidos de consumo? (Apenas checkout liberado)'}
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div className="w-full text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-3 py-2.5 rounded-xl text-center">
                  {errorMsg}
                </div>
              )}

              <div className="w-full flex gap-3 mt-1">
                <button type="button" onClick={triggerClose} className="flex-1 h-11 rounded-lg font-bold bg-current/5 hover:bg-current/10 transition-colors text-ink cursor-pointer text-[13px]">
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={toggleBlockMutation.isPending}
                  onClick={() => toggleBlockMutation.mutate(clientData.checkInId)}
                  className={`flex-1 h-11 rounded-lg font-bold text-white shadow-md transition-colors cursor-pointer text-[13px] flex items-center justify-center gap-2 disabled:opacity-50 ${clientData.isBlocked ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-danger hover:bg-danger-hover'}`}
                >
                  {toggleBlockMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : null}
                  {clientData.isBlocked ? 'Desbloquear' : 'Bloquear'}
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
