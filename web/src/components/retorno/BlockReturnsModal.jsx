import { useEffect, useId, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { OperationHeader } from '../common/OperationLayout';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { ReturnCardDetails } from './ReturnCardDetails';

export function BlockReturnsModal({ unitId, onClose }) {
  const titleId = useId();
  const searchId = useId();
  const reasonId = useId();
  const requestTitleId = useId();
  const queryClient = useQueryClient();
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });
  const grab = useScrollGrab({ suppressWithoutOverflow: true });
  const inputRef = useRef(null);
  const selectedButton = useRef(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['eligible-returns', unitId],
    queryFn: async () => (await api.get('/returns/eligible')).data
  });
  const { data: approvals } = useQuery({
    queryKey: ['my-approvals', 'return-removal', unitId],
    queryFn: async () => (await api.get('/notifications/approvals/mine', {
      params: { type: 'RETURN_BLOCK_APPROVAL' }
    })).data.approvals,
    refetchInterval: 10000
  });

  const request = useMutation({
    mutationFn: async ({ item, justification }) => (await api.post('/returns/block', {
      checkInId: item.id, reason: justification
    })).data,
    onSuccess: (_, { item }) => {
      queryClient.setQueryData(['my-approvals', 'return-removal', unitId], (items = []) => [
        ...items,
        { approvalStatus: 'PENDING', payload: { checkInId: item.id, returnUntil: item.returnUntil } }
      ]);
      queryClient.invalidateQueries({ queryKey: ['my-approvals', 'return-removal', unitId] });
      setMessage('Solicitação enviada à Gerência. O retorno continua disponível até a aprovação.');
      closeRequest();
    }
  });

  function closeRequest() {
    setSelected(null);
    setReason('');
    request.reset();
    requestAnimationFrame(() => {
      if (selectedButton.current && !selectedButton.current.disabled) selectedButton.current.focus();
      else inputRef.current?.focus();
    });
  }

  useEffect(() => {
    function handleEsc(event) {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (selected) {
        if (!request.isPending) closeRequest();
        return;
      }
      triggerClose();
    }
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  });

  const query = search.trim().toLocaleLowerCase('pt-BR');
  const returns = (data?.items || []).filter((item) => !query ||
    [item.guestName, item.comandaCode, item.playerDcode].some((value) => value?.toLocaleLowerCase('pt-BR').includes(query))
  );

  return (
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50"
      onClick={(event) => { if (event.target === backdropRef.current && !selected) triggerClose(); }}>
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="operation-window relative w-full min-w-0">
        <div ref={contentRef} className="operation-shell relative" style={{ opacity: 0 }}>
          <div className="contents" inert={selected ? '' : undefined}>
            <OperationHeader titleId={titleId} title="Bloquear retornos" subtitle="Selecione o retorno que deseja remover." onClose={triggerClose} />
            <div {...grab} className="operation-scroll no-scrollbar min-h-0">
              <div className="operation-main grid gap-4 px-4 py-5 sm:px-8">
                <div className="grid min-w-0 gap-2">
                  <label htmlFor={searchId} className="text-xs font-semibold opacity-70">Nome do cliente</label>
                  <div className="history-search w-full">
                    <Search size={18} aria-hidden="true" />
                    <input ref={inputRef} id={searchId} type="search" className="history-search-input" value={search}
                      placeholder="Buscar por nome ou código da comanda" onChange={(event) => setSearch(event.target.value)} autoFocus />
                  </div>
                </div>

                {message && <p role="status" className="text-xs font-semibold text-success">{message}</p>}
                {isLoading ? <div role="status" className="grid place-items-center py-12"><Loader2 size={25} className="animate-spin text-accent" aria-label="Carregando retornos" /></div>
                  : isError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-danger">
                    Não foi possível carregar os retornos. <button type="button" className="voucher-secondary" onClick={() => refetch()}>Tentar novamente</button>
                  </div>
                  : <div className="grid grid-cols-1 gap-x-4 gap-y-5 pt-1 pb-4 sm:grid-cols-2 lg:grid-cols-3">
                    {returns.map((item, index) => {
                      const pending = (approvals || []).some(({ approvalStatus, payload }) =>
                        approvalStatus === 'PENDING' && payload?.checkInId === item.id && payload.returnUntil === item.returnUntil);
                      return (
                        <article key={item.id} className={`surface-solid relative group min-w-0 rounded-2xl p-4 flex flex-col ${pending || selected ? '' : 'return-block-card-motion'}`}
                          style={{ animationDelay: `${index % 5 * -75}ms` }}>
                          <ReturnCardDetails item={item} action={pending ? <span className="shrink-0 text-[10px] font-semibold text-warning">Em análise</span> : false} />
                          {!pending && <button data-grab-option type="button" className="return-block-remove"
                            aria-label={`Solicitar remoção de ${item.guestName}, comanda ${item.comandaCode}`}
                            onClick={(event) => {
                              selectedButton.current = event.currentTarget;
                              setMessage('');
                              setSelected(item);
                            }}>
                            <X size={16} aria-hidden="true" />
                          </button>}
                        </article>
                      );
                    })}
                    {!returns.length && <p className="col-span-full rounded-2xl border border-dashed border-current/15 py-12 text-center text-sm opacity-70">
                      {data?.returnsEnabled === false ? 'Retornos desativados nesta unidade.' : 'Nenhum retorno encontrado.'}
                    </p>}
                  </div>}
              </div>
            </div>
          </div>
          {selected && <div className="absolute inset-0 z-10 grid place-items-center bg-black/35 backdrop-blur-sm p-4">
            <form role="dialog" aria-modal="true" aria-labelledby={requestTitleId}
              className="surface-glass-card w-full max-w-md max-h-full overflow-y-auto no-scrollbar rounded-3xl p-5 sm:p-6 grid gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                const justification = reason.trim();
                if (!request.isPending && justification.length >= 5) request.mutate({ item: selected, justification });
              }}>
              <div className="min-w-0 grid gap-1">
                <h2 id={requestTitleId} className="text-base font-bold">Solicitar remoção</h2>
                <p className="text-xs opacity-75 wrap-break-word">{selected.guestName} · {selected.comandaCode}</p>
              </div>
              <label htmlFor={reasonId} className="grid gap-2 text-xs font-semibold">
                Justificativa
                <textarea id={reasonId} autoFocus required maxLength={240} value={reason} aria-describedby={reasonId + '-help'}
                  onChange={(event) => setReason(event.target.value)} className="pos-input h-24! resize-none py-3" />
              </label>
              <p id={reasonId + '-help'} className="text-xs opacity-70">A Gerência precisa aprovar antes de remover o retorno.</p>
              {request.isError && <p role="alert" className="text-xs text-danger">{request.error?.response?.data?.error || 'Não foi possível enviar a solicitação.'}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className="voucher-secondary" disabled={request.isPending} onClick={closeRequest}>Cancelar</button>
                <button type="submit" className="btn-primary" disabled={request.isPending || reason.trim().length < 5}>
                  {request.isPending ? 'Enviando…' : 'Enviar à Gerência'}
                </button>
              </div>
            </form>
          </div>}
        </div>
      </div>
    </div>
  );
}
