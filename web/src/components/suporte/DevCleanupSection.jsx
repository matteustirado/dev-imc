import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Search,
  ShieldAlert,
  Trash2,
  Receipt,
  Wallet,
  FlaskConical,
  Plus,
  Copy,
  Check
} from 'lucide-react';
import { useDevCleanup } from './useSupport';
import { DevQaClosing } from './DevQaClosing';

function formatCurrency(val) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(Number(val || 0));
}

function formatDateTime(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function proofValid(p){return p.password.length>0&&/^[A-Za-z0-9_.:-]{8,80}$/.test(p.backupReference)&&p.backupConfirmed===true}
function CleanupProof({value,onChange,preview}){
 const update=(key,val)=>onChange(old=>({...old,[key]:val}));
 return <div className="flex flex-col gap-2 text-xs">
  <p className="text-ink-muted">A prévia expira em dois minutos. Verifique os vínculos e o backup externo antes de excluir.</p>
  <label className="flex flex-col gap-1">Referência do backup<input className="pos-input" maxLength={80} value={value.backupReference} onChange={e=>update('backupReference',e.target.value)} placeholder="ID do backup verificado"/></label>
  <label className="flex flex-col gap-1">{preview?'Senha fictícia de teste':'Senha atual'}<input className="pos-input" type="password" autoComplete={preview?'off':'current-password'} maxLength={256} value={value.password} onChange={e=>update('password',e.target.value)}/></label>
  <label className="flex items-start gap-2"><input type="checkbox" checked={value.backupConfirmed} onChange={e=>update('backupConfirmed',e.target.checked)}/><span>Confirmo o backup verificado e autorizo somente a exclusão inspecionada.</span></label>
 </div>
}
export function DevCleanupSection({ openShiftCode, section='all',preview=false }) {
  const {
    testCheckIns,
    loadingTestCheckIns,
    createTestCheckInMutation,
    deleteTestCheckInMutation,
    previewCheckInMutation,
    deleteCheckInMutation,
    previewShiftMutation,
    deleteShiftMutation
  } = useDevCleanup();

  const [testNickname, setTestNickname] = useState('');
  const [testError, setTestError] = useState('');
  const [testSuccess, setTestSuccess] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  const [checkInInput, setCheckInInput] = useState('');
  const [checkInPreview, setCheckInPreview] = useState(null);
  const [checkInConfirm, setCheckInConfirm] = useState('');
  const [checkInReason, setCheckInReason] = useState('');
  const [checkInProof,setCheckInProof]=useState({password:'',backupReference:'',backupConfirmed:false});
  const [checkInError, setCheckInError] = useState('');
  const [checkInSuccess, setCheckInSuccess] = useState('');

  const [shiftInput, setShiftInput] = useState('');
  const [shiftPreview, setShiftPreview] = useState(null);
  const [shiftConfirm, setShiftConfirm] = useState('');
  const [shiftReason, setShiftReason] = useState('');
  const [shiftProof,setShiftProof]=useState({password:'',backupReference:'',backupConfirmed:false});
  const [shiftError, setShiftError] = useState('');
  const [shiftSuccess, setShiftSuccess] = useState('');

  const handleCreateTestCheckIn = (e) => {
    e.preventDefault();
    setTestError('');
    setTestSuccess('');

    createTestCheckInMutation.mutate(
      { nickname: testNickname.trim() || undefined },
      {
        onSuccess: (data) => {
          const code = data?.checkIn?.comandaCode || '';
          setTestNickname('');
          setTestSuccess(`Comanda de teste ${code} criada com cliente descartável e isolada dos relatórios.`);
        },
        onError: (err) => {
          setTestError(err.response?.data?.error || 'Falha ao criar comanda de teste.');
        }
      }
    );
  };

  const handleDeleteTestCheckIn = (id) => {
    setTestError('');
    setTestSuccess('');

    if(!window.confirm('Excluir esta comanda marcada como teste e seus registros vinculados?'))return;
    deleteTestCheckInMutation.mutate(id, {
      onSuccess: (data) => {
        setTestSuccess(data.summary || 'Comanda de teste removida sem sobras.');
      },
      onError: (err) => {
        setTestError(err.response?.data?.error || 'Falha ao limpar comanda de teste.');
      }
    });
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((prev) => (prev === code ? '' : prev)), 1800);
    } catch {
      return;
    }
  };

  const handleInspectCheckIn = (e) => {
    e.preventDefault();
    const clean = checkInInput.trim();
    if (!clean) return;

    setCheckInError('');
    setCheckInSuccess('');
    setCheckInPreview(null);
    setCheckInConfirm('');
    setCheckInProof({password:'',backupReference:'',backupConfirmed:false});

    previewCheckInMutation.mutate(clean, {
      onSuccess: (data) => {
        setCheckInPreview(data);
      },
      onError: (err) => {
        setCheckInError(err.response?.data?.error || 'Erro ao inspecionar comanda.');
      }
    });
  };

  const handleDeleteCheckIn = () => {
    if (!checkInPreview?.canDelete) return;
    setCheckInError('');
    setCheckInSuccess('');

    deleteCheckInMutation.mutate(
      {
        id: checkInPreview.checkIn.id,
        confirmCode: checkInConfirm.trim(),
        reason: checkInReason.trim(),previewToken:checkInPreview.previewToken,...checkInProof
      },
      {
        onSuccess: (data) => {
          setCheckInSuccess(data.summary || 'Comanda excluída com sucesso.');
          setCheckInPreview(null);
          setCheckInInput('');
          setCheckInConfirm('');
          setCheckInReason('');
          setCheckInProof({password:'',backupReference:'',backupConfirmed:false});
        },
        onError: (err) => {
          setCheckInProof(old=>({...old,password:'',backupConfirmed:false}));
          setCheckInError(err.response?.data?.error || 'Falha ao excluir comanda.');
        }
      }
    );
  };

  const handleInspectShift = (e) => {
    e.preventDefault();
    const clean = shiftInput.trim();
    if (!clean) return;

    setShiftError('');
    setShiftSuccess('');
    setShiftPreview(null);
    setShiftConfirm('');
    setShiftProof({password:'',backupReference:'',backupConfirmed:false});

    previewShiftMutation.mutate(clean, {
      onSuccess: (data) => {
        setShiftPreview(data);
      },
      onError: (err) => {
        setShiftError(err.response?.data?.error || 'Erro ao inspecionar caixa.');
      }
    });
  };

  const handleDeleteShift = () => {
    if (!shiftPreview?.canDelete) return;
    setShiftError('');
    setShiftSuccess('');

    deleteShiftMutation.mutate(
      {
        id: shiftPreview.shift.id,
        confirmCode: shiftConfirm.trim(),
        reason: shiftReason.trim(),previewToken:shiftPreview.previewToken,...shiftProof
      },
      {
        onSuccess: (data) => {
          setShiftSuccess(data.summary || 'Caixa aberto excluído com sucesso.');
          setShiftPreview(null);
          setShiftInput('');
          setShiftConfirm('');
          setShiftReason('');
          setShiftProof({password:'',backupReference:'',backupConfirmed:false});
        },
        onError: (err) => {
          setShiftProof(old=>({...old,password:'',backupConfirmed:false}));
          setShiftError(err.response?.data?.error || 'Falha ao excluir caixa.');
        }
      }
    );
  };

  const checkInConfirmValid =
    Boolean(checkInPreview?.canDelete && checkInPreview?.previewToken) && proofValid(checkInProof) &&
    checkInReason.trim().length >= 5 &&
    (checkInConfirm.trim().toUpperCase() === checkInPreview?.confirmToken?.toUpperCase() ||
      checkInConfirm.trim() === checkInPreview?.checkIn?.id);

  const shiftConfirmValid =
    Boolean(shiftPreview?.canDelete && shiftPreview?.previewToken) && proofValid(shiftProof) &&
    shiftReason.trim().length >= 5 &&
    (shiftConfirm.trim().toUpperCase() === shiftPreview?.confirmToken?.toUpperCase() ||
      shiftConfirm.trim() === shiftPreview?.shift?.id);

  return (
    <div className="flex flex-col gap-5 shrink-0">
      {section==='all'&&<DevQaClosing />}
      {['all','testcheckins'].includes(section)&&<div className="surface-solid rounded-3xl p-5 border border-accent/35 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-accent-soft border border-accent/30 text-accent flex items-center justify-center shrink-0">
              <FlaskConical size={18} />
            </div>
            <div className="min-w-0">
              <strong className="text-xs font-bold text-ink block">
                Comanda de Teste (Homologação Isolada)
              </strong>
              <span className="text-[11px] text-ink-muted leading-snug block mt-0.5">
                Cria cliente descartável + comanda marcada como teste (fora de CMV, relatórios e fechamento). Permite homologar consumo, cancelamento e checkout, depois limpar tudo em 1 clique.
              </span>
            </div>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-accent-soft text-accent border border-accent/25 shrink-0">
            {testCheckIns.length} ativa(s) / fechada(s)
          </span>
        </div>

        <form onSubmit={handleCreateTestCheckIn} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={testNickname}
            onChange={(e) => setTestNickname(e.target.value)}
            placeholder="Nome do cliente descartável (opcional · padrão: Cliente Teste)"
            className="flex-1 min-w-52 h-10 px-3.5 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-semibold text-ink placeholder:text-ink-muted/60 outline-none focus:border-accent select-text"
          />
          <button
            type="submit"
            disabled={createTestCheckInMutation.isPending}
            className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-40"
          >
            {createTestCheckInMutation.isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Plus size={14} />
            )}
            <span>Abrir Comanda de Teste</span>
          </button>
        </form>

        {testError && (
          <div className="px-3.5 py-2.5 rounded-xl bg-danger-soft border border-danger/40 text-danger text-xs font-semibold flex items-start gap-2">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>{testError}</span>
          </div>
        )}

        {testSuccess && (
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-success text-xs font-semibold flex items-start gap-2">
            <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
            <span>{testSuccess}</span>
          </div>
        )}

        {loadingTestCheckIns ? (
          <div className="py-4 flex justify-center">
            <Loader2 size={18} className="animate-spin text-accent" />
          </div>
        ) : testCheckIns.length > 0 && (
          <div className="flex flex-col gap-2">
            {testCheckIns.map((tci) => {
              const isDeletingThis =
                deleteTestCheckInMutation.isPending && deleteTestCheckInMutation.variables === tci.id;
              return (
                <div
                  key={tci.id}
                  className="px-4 py-3 rounded-2xl bg-solid-panel border border-solid-border flex flex-wrap items-center justify-between gap-3 text-xs select-text"
                >
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="font-mono text-sm font-black text-accent">
                        {tci.comandaCode}
                      </strong>
                      <span className="font-bold text-ink truncate">{tci.guestName}</span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        tci.status === 'OPEN'
                          ? 'bg-emerald-500/15 text-success'
                          : 'bg-solid-card border border-solid-border text-ink-muted'
                      }`}>
                        {tci.status}
                      </span>
                    </div>
                    <span className="text-[11px] text-ink-muted mt-0.5">
                      Turno #{tci.shiftCode} · {tci.ordersCount} pedido(s) ({tci.itemsCount} item(ns)
                      {tci.pendingItemsCount > 0 ? `, ${tci.pendingItemsCount} fila` : ''}) · {tci.checkoutsCount} checkout(s) · {formatCurrency(tci.totalConsumed)} · {formatDateTime(tci.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyCode(tci.comandaCode)}
                      className="h-8 px-2.5 rounded-lg bg-solid-card hover:border-accent border border-solid-border text-ink text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      title="Copiar código da comanda para usar no PDV/Checkout"
                    >
                      {copiedCode === tci.comandaCode ? <Check size={12} className="text-success" /> : <Copy size={12} />}
                      <span>{copiedCode === tci.comandaCode ? 'Copiado' : 'Copiar'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={deleteTestCheckInMutation.isPending}
                      onClick={() => handleDeleteTestCheckIn(tci.id)}
                      className="h-8 px-3 rounded-lg bg-danger-soft hover:bg-danger text-danger hover:text-white border border-danger/30 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40"
                      title="Excluir comanda de teste, pedidos, checkouts, restaurar estoque/lotes e remover cliente descartável"
                    >
                      {isDeletingThis ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                      <span>Limpar Tudo</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>}

      {['all','cleanupcheckin','cleanupshift'].includes(section)&&<div className="flex flex-col gap-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-danger flex items-center gap-2">
            <ShieldAlert size={14} /> Zona Crítica DEV · Exclusão Manual de Registros Abertos
          </h3>
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            Somente registros OPEN · Auditado
          </span>
        </div>

        <div className={'grid grid-cols-1 gap-4 '+(section==='all'?'lg:grid-cols-2':'')}>
          {['all','cleanupcheckin'].includes(section)&&<div className="surface-solid rounded-3xl p-5 border border-danger/30 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-danger-soft border border-danger/30 text-danger flex items-center justify-center shrink-0">
                <Receipt size={18} />
              </div>
              <div className="min-w-0">
                <strong className="text-xs font-bold text-ink block">Excluir Comanda Aberta</strong>
                <span className="text-[11px] text-ink-muted leading-snug block mt-0.5">
                  Remove a comanda aberta, estorna estoque/reservas, libera armário/pulseira e preserva o cliente.
                </span>
              </div>
            </div>

            <form onSubmit={handleInspectCheckIn} className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                <input
                  type="text"
                  value={checkInInput}
                  onChange={(e) => setCheckInInput(e.target.value)}
                  placeholder="Código da comanda ou UUID..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-semibold text-ink placeholder:text-ink-muted/60 outline-none focus:border-accent select-text"
                />
              </div>
              <button
                type="submit"
                disabled={!checkInInput.trim() || previewCheckInMutation.isPending}
                className="h-10 px-4 rounded-xl bg-solid-panel hover:border-accent border border-solid-border-strong text-xs font-bold text-ink flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
              >
                {previewCheckInMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Inspecionar'}
              </button>
            </form>

            {checkInError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-danger-soft border border-danger/40 text-danger text-xs font-semibold flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{checkInError}</span>
              </div>
            )}

            {checkInSuccess && (
              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-success text-xs font-semibold flex items-start gap-2">
                <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                <span>{checkInSuccess}</span>
              </div>
            )}

            {checkInPreview && (
              <div className="rounded-2xl bg-solid-panel border border-solid-border p-4 flex flex-col gap-3 text-xs select-text">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <strong className="text-ink font-black text-sm block truncate">
                      #{checkInPreview.checkIn.comandaCode} · {checkInPreview.checkIn.playerName}
                    </strong>
                    <span className="text-[10px] font-mono text-ink-muted block truncate">
                      {checkInPreview.checkIn.id}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                    checkInPreview.canDelete ? 'bg-emerald-500/15 text-success' : 'bg-danger-soft text-danger'
                  }`}>
                    {checkInPreview.checkIn.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-ink-muted">
                  <span>Turno: <strong className="text-ink font-mono">#{checkInPreview.checkIn.shiftCode}</strong> ({checkInPreview.checkIn.shiftStatus})</span>
                  <span>Abertura: <strong className="text-ink">{formatDateTime(checkInPreview.checkIn.createdAt)}</strong></span>
                  <span>Armário: <strong className="text-ink">{checkInPreview.checkIn.lockerNumber || 'Nenhum'}</strong></span>
                  <span>Pulseira: <strong className="text-ink">{checkInPreview.checkIn.wristbandNumber || 'Nenhuma'}</strong></span>
                  <span>Pedidos/Itens: <strong className="text-ink">{checkInPreview.impact.ordersCount} / {checkInPreview.impact.orderItemsCount}</strong></span>
                  <span>Estoque a estornar: <strong className="text-ink">{checkInPreview.impact.stockItemsToRestore} item(ns)</strong></span>
                </div>

                {checkInPreview.blockers.length > 0 ? (
                  <div className="rounded-xl bg-danger-soft border border-danger/30 p-3 flex flex-col gap-1 text-danger text-[11px] font-semibold">
                    {checkInPreview.blockers.map((msg, idx) => (
                      <span key={idx}>• {msg}</span>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5 pt-2 border-t border-solid-border">
                    <input
                      type="text"
                      value={checkInReason}
                      onChange={(e) => setCheckInReason(e.target.value)}
                      placeholder="Motivo da exclusão (mín. 5 caracteres)..."
                      className="w-full h-9 px-3 rounded-xl bg-solid border border-solid-border-strong text-xs font-medium text-ink placeholder:text-ink-muted/60 outline-none focus:border-danger"
                    />
                    <input
                      type="text"
                      value={checkInConfirm}
                      onChange={(e) => setCheckInConfirm(e.target.value)}
                      placeholder={`Digite ${checkInPreview.confirmToken} para confirmar`}
                      className="w-full h-9 px-3 rounded-xl bg-solid border border-solid-border-strong text-xs font-mono font-bold text-ink placeholder:text-ink-muted/60 outline-none focus:border-danger"
                    />
                    <CleanupProof value={checkInProof} onChange={setCheckInProof} preview={preview}/>
                    <button
                      type="button"
                      disabled={!checkInConfirmValid || deleteCheckInMutation.isPending}
                      onClick={handleDeleteCheckIn}
                      className="h-10 px-4 rounded-xl bg-danger text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 transition-opacity"
                    >
                      {deleteCheckInMutation.isPending ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Trash2 size={14} />
                      )}
                      <span>Excluir Comanda Permanentemente</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>}

          {['all','cleanupshift'].includes(section)&&<div className="surface-solid rounded-3xl p-5 border border-danger/30 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-danger-soft border border-danger/30 text-danger flex items-center justify-center shrink-0">
                  <Wallet size={18} />
                </div>
                <div className="min-w-0">
                  <strong className="text-xs font-bold text-ink block">Excluir Caixa Aberto</strong>
                  <span className="text-[11px] text-ink-muted leading-snug block mt-0.5">
                    Exige caixa OPEN sem comandas, pedidos ou checkouts vinculados.
                  </span>
                </div>
              </div>
              {openShiftCode && (
                <button
                  type="button"
                  onClick={() => setShiftInput(openShiftCode)}
                  className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg bg-solid-panel border border-solid-border-strong text-accent hover:border-accent shrink-0 cursor-pointer"
                  title="Preencher com o caixa aberto atual"
                >
                  Atual #{openShiftCode}
                </button>
              )}
            </div>

            <form onSubmit={handleInspectShift} className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                <input
                  type="text"
                  value={shiftInput}
                  onChange={(e) => setShiftInput(e.target.value)}
                  placeholder="ID do caixa (UUID ou 8 primeiros chars)..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-solid-panel border border-solid-border-strong text-xs font-semibold text-ink placeholder:text-ink-muted/60 outline-none focus:border-accent select-text"
                />
              </div>
              <button
                type="submit"
                disabled={!shiftInput.trim() || previewShiftMutation.isPending}
                className="h-10 px-4 rounded-xl bg-solid-panel hover:border-accent border border-solid-border-strong text-xs font-bold text-ink flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
              >
                {previewShiftMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Inspecionar'}
              </button>
            </form>

            {shiftError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-danger-soft border border-danger/40 text-danger text-xs font-semibold flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{shiftError}</span>
              </div>
            )}

            {shiftSuccess && (
              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-success text-xs font-semibold flex items-start gap-2">
                <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                <span>{shiftSuccess}</span>
              </div>
            )}

            {shiftPreview && (
              <div className="rounded-2xl bg-solid-panel border border-solid-border p-4 flex flex-col gap-3 text-xs select-text">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <strong className="text-ink font-black text-sm block truncate">
                      Caixa #{shiftPreview.shift.code} · {shiftPreview.shift.openedByName}
                    </strong>
                    <span className="text-[10px] font-mono text-ink-muted block truncate">
                      {shiftPreview.shift.id}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                    shiftPreview.canDelete ? 'bg-emerald-500/15 text-success' : 'bg-danger-soft text-danger'
                  }`}>
                    {shiftPreview.shift.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-ink-muted">
                  <span>Abertura: <strong className="text-ink">{formatDateTime(shiftPreview.shift.openedAt)}</strong></span>
                  <span>Saldo Inicial: <strong className="text-ink">{formatCurrency(shiftPreview.shift.initialBalance)}</strong></span>
                  <span>Comandas: <strong className="text-ink">{shiftPreview.impact.checkInsCount}</strong></span>
                  <span>Checkouts: <strong className="text-ink">{shiftPreview.impact.checkoutsCount}</strong></span>
                  <span>Pedidos: <strong className="text-ink">{shiftPreview.impact.ordersCount}</strong></span>
                  <span>Mov. Caixa: <strong className="text-ink">{shiftPreview.impact.cashMovementsCount}</strong></span>
                </div>

                {shiftPreview.blockers.length > 0 ? (
                  <div className="rounded-xl bg-danger-soft border border-danger/30 p-3 flex flex-col gap-1 text-danger text-[11px] font-semibold">
                    {shiftPreview.blockers.map((msg, idx) => (
                      <span key={idx}>• {msg}</span>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5 pt-2 border-t border-solid-border">
                    <input
                      type="text"
                      value={shiftReason}
                      onChange={(e) => setShiftReason(e.target.value)}
                      placeholder="Motivo da exclusão (mín. 5 caracteres)..."
                      className="w-full h-9 px-3 rounded-xl bg-solid border border-solid-border-strong text-xs font-medium text-ink placeholder:text-ink-muted/60 outline-none focus:border-danger"
                    />
                    <input
                      type="text"
                      value={shiftConfirm}
                      onChange={(e) => setShiftConfirm(e.target.value)}
                      placeholder={`Digite ${shiftPreview.confirmToken} para confirmar`}
                      className="w-full h-9 px-3 rounded-xl bg-solid border border-solid-border-strong text-xs font-mono font-bold text-ink placeholder:text-ink-muted/60 outline-none focus:border-danger"
                    />
                    <CleanupProof value={shiftProof} onChange={setShiftProof} preview={preview}/>
                    <button
                      type="button"
                      disabled={!shiftConfirmValid || deleteShiftMutation.isPending}
                      onClick={handleDeleteShift}
                      className="h-10 px-4 rounded-xl bg-danger text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 transition-opacity"
                    >
                      {deleteShiftMutation.isPending ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Trash2 size={14} />
                      )}
                      <span>Excluir Caixa Permanentemente</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>}
        </div>
      </div>}
    </div>
  );
}
