import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eye, Image, Loader2, XCircle } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

const kinds = { SAFETY: 'Segurança', CONDUCT: 'Conduta', RULES: 'Descumprimento de regras', OTHER: 'Outro' };
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function formatDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateTime.format(date) : 'Não informada';
}

export function ClientBlockReview({ notification, canReview }) {
  const queryClient = useQueryClient();
  const id = notification.metadata?.incidentId;
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [note, setNote] = useState('');
  const photoRef = useRef(null);
  const [photoUrl, setPhotoUrl] = useState('');
  const [accepting, setAccepting] = useState(false);

  useEffect(() => () => { if (photoRef.current) URL.revokeObjectURL(photoRef.current); }, []);

  const load = useMutation({
    mutationFn: async () => (await api.get('/client-blocks/' + id)).data,
    onSuccess: setDetail
  });
  const photo = useMutation({
    mutationFn: async () => (await api.get('/client-blocks/' + id + '/photo', { responseType: 'blob' })).data,
    onSuccess: (blob) => {
      if (photoRef.current) URL.revokeObjectURL(photoRef.current);
      photoRef.current = URL.createObjectURL(blob);
      setPhotoUrl(photoRef.current);
    }
  });
  const decide = useMutation({
    mutationFn: async (decision) => (await api.patch('/client-blocks/' + id + '/decision', { decision, note })).data,
    onSuccess: (result) => {
      setDetail((current) => current ? { ...current, status: result.status } : current);
      setAccepting(false);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['active-checkins'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    }
  });

  if (!canReview || !id) return null;
  const status = notification.approvalStatus || notification.metadata?.approvalStatus;
  const pending = !notification.confirmedAt && detail?.status !== 'APPROVED' && detail?.status !== 'REJECTED';
  const error = decide.error?.response?.data?.error || load.error?.response?.data?.error || (photo.isError ? 'Não foi possível abrir a foto.' : '');
  const stop = (event) => event.stopPropagation();

  return (
    <section className="grid min-w-0 gap-2 border-t border-current/10 pt-2" aria-label="Revisão de bloqueio" onClick={stop}>
      {notification.confirmedAt && <p className="text-xs font-semibold">{status === 'APPROVED' ? 'Aprovado' : 'Recusado'}{notification.confirmedByName ? ' por ' + notification.confirmedByName : ''}</p>}
      <button type="button" className="voucher-secondary flex items-center gap-2 justify-center" aria-expanded={open}
        disabled={load.isPending} onClick={() => {
          if (open && photoRef.current) {
            URL.revokeObjectURL(photoRef.current);
            photoRef.current = null;
            setPhotoUrl('');
          }
          setOpen(!open);
          if (!open) load.mutate();
        }}>
        {load.isPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
        {open ? 'Recolher ocorrência' : 'Revisar ocorrência'}
      </button>
      {error && <p className="text-xs font-semibold text-danger" role="alert">{error}</p>}
      {open && detail && <div className="grid min-w-0 gap-2 text-xs">
        <p className="font-semibold wrap-break-word">{detail.name}{detail.username ? ' · @' + detail.username : ''}</p>
        <p className="text-work-muted">{detail.account ? 'Bloqueio da conta do site' : 'Bloqueio limitado à comanda e ao retorno desta visita'}</p>
        <p className="text-work-muted wrap-break-word">{kinds[detail.kind] || 'Outro'} · {detail.location} · {formatDate(detail.occurredAt)}</p>
        <p className="wrap-break-word"><strong>Motivo:</strong> {detail.reason}</p>
        <p><strong>Período:</strong> {detail.blockDurationDays ? detail.blockDurationDays + ' dias' : 'Indeterminado'}</p>
        {detail.blockExpiresAt && <p><strong>Até:</strong> {formatDate(detail.blockExpiresAt)}</p>}
        <p className="whitespace-pre-wrap wrap-break-word select-text">{detail.report}</p>
        {detail.measures && <p className="wrap-break-word"><strong>Medidas tomadas:</strong> {detail.measures}</p>}
        {detail.hasPhoto && (photoUrl ? <img src={photoUrl} alt="Foto anexada à ocorrência" className="max-h-64 w-full object-contain rounded-lg" />
          : <button type="button" className="voucher-secondary flex items-center gap-2 w-fit" disabled={photo.isPending}
            onClick={() => photo.mutate()}><Image size={14} aria-hidden="true" /> {photo.isPending ? 'Abrindo…' : 'Ver foto reservada'}</button>)}
        {pending && <div className="grid min-w-0 gap-2">
          <label className="grid gap-1 text-xs">
            <span>Nota interna da decisão (opcional)</span>
            <textarea className="pos-input h-16! resize-none" maxLength={180} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          {accepting && <p className="text-xs font-semibold">Confirmar aplica o bloqueio agora.</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" className="voucher-secondary flex items-center gap-1.5" disabled={decide.isPending}
              onClick={() => accepting ? setAccepting(false) : decide.mutate('REJECTED')}>
              <XCircle size={14} aria-hidden="true" /> {accepting ? 'Voltar' : 'Recusar'}
            </button>
            <button type="button" className="btn-primary flex items-center gap-1.5" disabled={decide.isPending}
              onClick={() => accepting ? decide.mutate('APPROVED') : setAccepting(true)}>
              <CheckCircle2 size={14} aria-hidden="true" /> {accepting ? 'Confirmar bloqueio' : 'Aprovar'}
            </button>
          </div>
        </div>}
      </div>}
    </section>
  );
}

export function ClientBlockFeedback({ notification }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => (await api.post('/client-blocks/' + notification.metadata.incidentId + '/feedback')).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });
  const sent = notification.metadata?.feedbackSent || mutation.isSuccess;
  return (
    <div className="grid justify-items-end gap-2 border-t border-current/10 pt-2">
      {sent ? <span role="status" className="text-xs font-semibold text-success">Feedback solicitado</span>
        : <button type="button" className="voucher-secondary" disabled={mutation.isPending}
          onClick={(event) => { event.stopPropagation(); mutation.mutate(); }}>
          {mutation.isPending ? 'Solicitando…' : 'Solicitar feedback'}
        </button>}
      {mutation.isError && <p role="alert" className="text-xs text-danger">{mutation.error.response?.data?.error || 'Não foi possível solicitar feedback.'}</p>}
    </div>
  );
}
