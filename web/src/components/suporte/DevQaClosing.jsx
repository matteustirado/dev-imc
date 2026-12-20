import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { FlaskConical } from 'lucide-react';

const shiftPath = '/support/dev/qa-shift';
const closingPath = (id) => '/support/dev/qa-closing/' + encodeURIComponent(id);

export function DevQaClosing() {
  const client = useQueryClient();
  const [balance, setBalance] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [reason, setReason] = useState('');
  const enabled = useQuery({
    queryKey: ['dev-qa-shift-available'],
    queryFn: async () => (await api.get(shiftPath)).data.enabled,
    retry: false
  });
  const refresh = () => {
    for (const key of ['current-shift', 'operational-summary', 'operational-history', 'close-shift-data', 'dev-overview', 'notifications']) {
      client.invalidateQueries({ queryKey: [key] });
    }
  };
  const open = useMutation({
    mutationFn: async () => (await api.post(shiftPath, { initialBalance: balance || '0' })).data,
    onSuccess: ({ shift }) => { setCode(shift.id); refresh(); }
  });
  const preview = useMutation({ mutationFn: async (id) => (await api.get(closingPath(id))).data });
  const remove = useMutation({
    mutationFn: async (id) => (await api.delete(closingPath(id), { data: { confirmCode: confirmation, reason } })).data,
    onSuccess: () => { preview.reset(); setConfirmation(''); setReason(''); refresh(); }
  });
  const busy = open.isPending || preview.isPending || remove.isPending;
  const error = [open, preview, remove].find((mutation) => mutation.error)?.error;
  const result = preview.data?.id === code ? preview.data : null;

  const inspect = (event) => {
    event.preventDefault();
    setConfirmation('');
    setReason('');
    remove.reset();
    open.reset();
    preview.mutate(code);
  };

  return (
    <section className="surface-solid flex flex-col gap-4 rounded-3xl border border-accent/35 p-5" aria-labelledby="dev-qa-shift-title">
      <h3 id="dev-qa-shift-title" className="flex items-center gap-2 font-bold text-ink">
        <FlaskConical size={18} className="text-accent" /> Turno de teste
      </h3>
      {enabled.isLoading && <p className="text-sm">Consultando unidade...</p>}
      {enabled.isError && <p role="alert" className="text-sm text-danger">Não foi possível consultar a homologação.</p>}
      {enabled.isSuccess && !enabled.data && <p className="text-sm text-work-muted">Disponível apenas em unidade de homologação.</p>}
      {enabled.data && (
        <>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); preview.reset(); remove.reset(); open.mutate(); }}>
            <label className="min-w-0 flex-1 text-sm">
              Fundo de caixa (R$)
              <input className="pos-input mt-1 w-full" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0,00" />
            </label>
            <button type="submit" className="btn-primary" disabled={busy}>Abrir turno de teste</button>
          </form>
          {open.data?.shift?.id && <p role="status" className="text-sm text-success">Turno #{open.data.shift.id} aberto para teste.</p>}
          <form className="flex flex-wrap items-end gap-3" onSubmit={inspect}>
            <label className="min-w-0 flex-1 text-sm">
              Código do fechamento
              <input className="pos-input mt-1 w-full" value={code} onChange={(e) => setCode(e.target.value.trim().toUpperCase())} placeholder="T12345" maxLength={6} />
            </label>
            <button type="submit" className="btn-secondary" disabled={busy || !/^T[0-9]{5}$/.test(code)}>Conferir exclusão</button>
          </form>
          {result && (
            <div className="flex flex-col gap-3 rounded-2xl border border-current/15 p-4">
              <p className="text-sm font-semibold">Fechamento #{result.id}</p>
              <p className="text-sm text-work-muted">
                {result.impact.cashMovementRecords} movimentação(ões) · {result.impact.shiftReconciliationRecords} conciliação(ões)
              </p>
              {!result.canDelete ? (
                <p role="status" className="text-sm text-warning">
                  Limpe primeiro as comandas e os vínculos de teste: {result.impact.checkIns} comanda(s), {result.impact.checkoutRecords} checkout(s), {result.impact.orders} pedido(s) e {result.impact.checkInEventRecords} evento(s).
                </p>
              ) : (
                <>
                  <p className="text-sm text-work-muted">A exclusão é permanente. O registro de auditoria será preservado.</p>
                  <label className="text-sm">Motivo
                    <input className="pos-input mt-1 w-full" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
                  </label>
                  <label className="text-sm">Digite {result.id} para confirmar
                    <input className="pos-input mt-1 w-full" value={confirmation} onChange={(e) => setConfirmation(e.target.value.trim().toUpperCase())} maxLength={6} />
                  </label>
                  <button type="button" className="btn-secondary text-danger" disabled={busy || reason.trim().length < 5 || confirmation !== result.id} onClick={() => remove.mutate(result.id)}>Excluir fechamento de teste</button>
                </>
              )}
            </div>
          )}
          {remove.data?.success && <p role="status" className="text-sm text-success">Fechamento #{remove.data.id} removido.</p>}
          {error && <p role="alert" className="text-sm text-danger">{error.response?.data?.error || 'A operação falhou. Tente novamente.'}</p>}
        </>
      )}
    </section>
  );
}
