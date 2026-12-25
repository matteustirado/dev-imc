import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { api } from '../../services/api';

const path = '/support/dev/qa-native';
const key = ['dev-native-qa'];
const currency = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const methods = { CASH: 'Dinheiro', PIX: 'Pix', DEBIT_CARD: 'Débito', CREDIT_CARD: 'Crédito' };
const countKey = { CASH: 'cash', PIX: 'pix', DEBIT_CARD: 'debit', CREDIT_CARD: 'credit' };
const zeroCounts = { cash: '0', pix: '0', debit: '0', credit: '0' };

function Amount({ label, value, onChange }) {
  return (
    <label className="min-w-0 text-sm">
      {label}
      <input className="pos-input mt-1 w-full" type="text" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function DevQaClosing() {
  const client = useQueryClient();
  const view = useQuery({ queryKey: key, queryFn: async () => (await api.get(path)).data, retry: false });
  const [balance, setBalance] = useState('100');
  const [additional, setAdditional] = useState(true);
  const [checkIn, setCheckIn] = useState('');
  const [payment, setPayment] = useState({ CASH: '20', PIX: '10', DEBIT_CARD: '0', CREDIT_CARD: '0' });
  const [cash, setCash] = useState('5');
  const [kind, setKind] = useState('WITHDRAWAL');
  const [counts, setCounts] = useState(zeroCounts);
  const [confirmCode, setConfirmCode] = useState('');
  const [reason, setReason] = useState('');
  const action = useMutation({
    mutationFn: async ({ operation, values }) => (await api.post(path + '/' + operation, values)).data,
    onSuccess: (data) => {
      client.setQueryData(key, data);
      if (!data.shift) { setConfirmCode(''); setReason(''); setCounts(zeroCounts); setCheckIn(''); }
    },
    onError: () => client.invalidateQueries({ queryKey: key })
  });
  const data = view.data;
  const shift = data?.shift;
  const selected = data?.checkIns.find(({ id }) => id === checkIn) || data?.checkIns.at(-1);
  const closed = shift?.status === 'CLOSED';
  const busy = view.isLoading || action.isPending;
  const operate = (operation, values = {}) => action.mutate({ operation, values: { shiftId: shift?.id, checkInId: selected?.id, ...values } });
  const error = action.error || view.error;

  return (
    <section className="surface-solid min-w-0 flex flex-col gap-4 rounded-3xl border border-accent/35 p-5" aria-labelledby="dev-qa-shift-title">
      <div>
        <h3 id="dev-qa-shift-title" className="flex items-center gap-2 font-bold text-ink">
          <FlaskConical size={18} className="text-accent" /> Turno de teste
        </h3>
        <p className="mt-1 text-sm text-work-muted">Os valores são fictícios e não entram no caixa oficial.</p>
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error.response?.data?.error || 'Falha ao consultar o turno de teste.'}</p>}
      {view.isLoading && <p role="status" className="text-sm">Consultando turno de teste...</p>}
      {!shift && view.isSuccess && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); operate('open', { initialBalance: balance }); }}>
          <Amount label="Fundo de caixa (R$)" value={balance} onChange={setBalance} />
          <button type="submit" className="btn-primary" disabled={busy}>Abrir turno de teste</button>
        </form>
      )}

      {shift && (
        <>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <strong>#{shift.id} · {closed ? 'Encerrado' : 'Aberto'}</strong>
            <span>Fundo inicial: {currency(shift.initialBalance)}</span>
          </div>

          {!closed && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => operate('checkin', { additional })}>Fazer check-in fictício</button>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={additional} onChange={(e) => setAdditional(e.target.checked)} /> Incluir adicional de R$ 10,00</label>
              </div>
              {selected && (
                <div className="flex flex-col gap-3">
                  <label className="text-sm">Comanda de teste
                    <select className="pos-input glass-select mt-1 w-full" value={selected.id} onChange={(e) => setCheckIn(e.target.value)}>
                      {data.checkIns.map((item) => <option key={item.id} value={item.id}>{item.comandaCode} · {item.status === 'OPEN' ? 'Aberta' : 'Encerrada'}</option>)}
                    </select>
                  </label>
                  {selected.status === 'OPEN' ? (
                    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); operate('checkout', { payments: payment }); }}>
                      <div className="grid grid-cols-2 gap-3">
                        {Object.entries(methods).map(([method, label]) => <Amount key={method} label={label} value={payment[method]} onChange={(value) => setPayment({ ...payment, [method]: value })} />)}
                      </div>
                      <button type="submit" className="btn-secondary self-start" disabled={busy}>Dar checkout fictício</button>
                    </form>
                  ) : (
                    <button type="button" className="btn-secondary self-start" disabled={busy || !selected.returnUntil} onClick={() => operate('return')}>Testar retorno</button>
                  )}
                </div>
              )}

              <form className="flex flex-wrap items-end gap-3 border-t border-current/15 pt-4" onSubmit={(e) => { e.preventDefault(); operate('movement', { kind, amount: cash }); }}>
                <label className="text-sm">Movimentação do teste
                  <select className="pos-input glass-select mt-1 w-full" value={kind} onChange={(e) => setKind(e.target.value)}>
                    <option value="WITHDRAWAL">Sangria</option>
                    <option value="FISCAL_EXPENSE">NF fictícia</option>
                  </select>
                </label>
                <Amount label="Valor (R$)" value={cash} onChange={setCash} />
                <button type="submit" className="btn-secondary" disabled={busy}>Registrar no teste</button>
              </form>

              <form className="flex flex-col gap-3 border-t border-current/15 pt-4" onSubmit={(e) => { e.preventDefault(); operate('close', { counts }); }}>
                <h4 className="text-sm font-bold">Valores contados</h4>
                <div className="grid grid-cols-2 gap-3">
                  {Object.entries(methods).map(([method, label]) => <Amount key={method} label={label} value={counts[countKey[method]]} onChange={(value) => setCounts({ ...counts, [countKey[method]]: value })} />)}
                </div>
                <button type="submit" className="btn-primary self-start" disabled={busy || data.checkIns.some((item) => item.status === 'OPEN')}>Fechar caixa de teste</button>
              </form>
            </>
          )}

          <div className="flex flex-col gap-2 text-sm">
            {data.checkouts.map((item) => <p key={item.id}>Checkout de {currency(item.total)} · Troco {currency(item.change)} · {item.checkoutPaymentRecords.map((p) => (methods[p.method] || p.method) + ' ' + currency(p.amount)).join(' · ')}</p>)}
            {data.movements.map((item) => <p key={item.id}>{item.kind === 'WITHDRAWAL' ? 'Sangria' : 'NF fictícia'} · {currency(item.amount)}</p>)}
          </div>

          {closed && (
            <>
              <div className="flex flex-col gap-2 rounded-2xl border border-current/15 p-4 text-sm" aria-label="Conciliação do turno de teste">
                {data.reconciliations.map((row) => <p key={row.method}>{methods[row.method]} · Esperado {currency(row.expected)} · Contado {currency(row.counted)} · Diferença {currency(Number(row.counted) - Number(row.expected))}</p>)}
              </div>
              {selected ? (
                <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); operate('cleanup-checkin', { confirmCode }); }}>
                  <label className="text-sm">Comanda de teste
                    <select className="pos-input glass-select mt-1 w-full" value={selected.id} onChange={(e) => { setCheckIn(e.target.value); setConfirmCode(''); }}>
                      {data.checkIns.map((item) => <option key={item.id} value={item.id}>{item.comandaCode}</option>)}
                    </select>
                  </label>
                  <label className="text-sm">Confirme {selected.comandaCode}<input className="pos-input mt-1 w-full" value={confirmCode} onChange={(e) => setConfirmCode(e.target.value.toUpperCase())} /></label>
                  <button type="submit" className="btn-secondary text-danger" disabled={busy || confirmCode !== selected.comandaCode}>Excluir comanda de teste</button>
                </form>
              ) : (
                <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); operate('remove-close', { confirmCode, reason }); }}>
                  <label className="text-sm">Motivo<input className="pos-input mt-1 w-full" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></label>
                  <label className="text-sm">Confirme {shift.id}<input className="pos-input mt-1 w-full" value={confirmCode} onChange={(e) => setConfirmCode(e.target.value.toUpperCase())} /></label>
                  <button type="submit" className="btn-secondary text-danger self-start" disabled={busy || confirmCode !== shift.id || reason.trim().length < 5}>Excluir fechamento de teste</button>
                </form>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
