import { useEffect, useState } from 'react';
import { X, Lock, Loader2, Clock, AlertTriangle, Ban } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { formatReturnDeadline } from './useReturn';

export function BlockReturnsModal({ unitId, originRect, onClose }) {
  const queryClient = useQueryClient();
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const [errorMsg, setErrorMsg] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['eligible-returns', unitId],
    queryFn: async () => {
      const response = await api.get('/returns/eligible');
      return response.data;
    }
  });

  const eligibleItems = data?.items || [];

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

  const blockMutation = useMutation({
    mutationFn: async (checkInId = null) => {
      const response = await api.post('/returns/block', checkInId ? { checkInId } : {});
      return response.data;
    },
    onSuccess: () => {
      setErrorMsg('');
      queryClient.invalidateQueries({ queryKey: ['eligible-returns', unitId] });
      queryClient.invalidateQueries({ queryKey: ['operational-summary', unitId] });
    },
    onError: (err) => {
      setErrorMsg(err.response?.data?.error || 'Erro ao bloquear retorno.');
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
        className="surface-glass-card relative w-[calc(100vw-32px)] max-w-xl max-h-[82vh] rounded-4xl flex flex-col shadow-2xl overflow-hidden"
      >
        <div ref={contentRef} className="flex-1 flex flex-col min-h-0" style={{ opacity: 0 }}>
          <div className="flex items-center justify-between px-6 py-5 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-danger-soft text-danger flex items-center justify-center shrink-0">
                <Lock size={18} />
              </div>
              <div>
                <h2 className="text-lg font-bold tracking-tight leading-tight">Bloquear Retornos</h2>
                <p className="text-xs opacity-60 mt-0.5">Revogar direito de reentrada dentro do prazo</p>
              </div>
            </div>
            <button type="button" onClick={triggerClose} className="btn-secondary w-9 h-9 p-0 rounded-full flex items-center justify-center cursor-pointer">
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar p-6 flex flex-col gap-3 min-h-0">
            {errorMsg && (
              <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-4 py-3 rounded-xl flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {isLoading ? (
              <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
            ) : eligibleItems.length === 0 ? (
              <div className="py-12 text-center text-xs font-semibold opacity-60 border border-dashed border-current/15 rounded-2xl">
                Nenhum retorno ativo dentro do prazo no momento.
              </div>
            ) : (
              eligibleItems.map((item) => (
                <div key={item.id} className="surface-solid rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div className="flex flex-col min-w-0">
                    <strong className="text-sm font-bold text-ink truncate">{item.guestName}</strong>
                    <div className="flex items-center gap-3 text-xs mt-0.5">
                      <span className="font-bold text-sky-500 tabular-nums">{item.comandaCode}</span>
                      <span className="text-warning font-semibold flex items-center gap-1">
                        <Clock size={12} /> {formatReturnDeadline(item.returnUntil)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={blockMutation.isPending}
                    onClick={() => blockMutation.mutate(item.id)}
                    className="h-9 px-3.5 rounded-xl bg-danger-soft hover:bg-danger text-danger hover:text-white border border-danger/30 text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                  >
                    Revogar
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="px-6 py-4 border-t border-current/10 bg-current/5 flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs font-semibold opacity-70 tabular-nums">
              {eligibleItems.length} retorno(s) elegível(is)
            </span>
            <button
              type="button"
              disabled={eligibleItems.length === 0 || blockMutation.isPending}
              onClick={() => blockMutation.mutate(null)}
              className="h-11 px-5 rounded-xl bg-danger hover:brightness-110 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-2 disabled:opacity-40"
            >
              {blockMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Ban size={15} />}
              Bloquear Todos ({eligibleItems.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}