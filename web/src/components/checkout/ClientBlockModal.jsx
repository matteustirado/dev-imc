import { useEffect, useId, useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, Search, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useNfcReader } from '../../hooks/useNfcReader';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useSystem } from '../sistemas/useSystem';
import { GlassDatePicker } from '../common/GlassDatePicker';
import { NfcButton } from '../common/NfcButton';
import { OperationHeader } from '../common/OperationLayout';

const kinds = [
  ['SAFETY', 'Segurança'],
  ['CONDUCT', 'Conduta'],
  ['RULES', 'Descumprimento de regras'],
  ['OTHER', 'Outro']
];

function localDateTime() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
}

async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024 || !file.size) {
    throw new Error('Selecione uma foto JPEG, PNG ou WebP de até 8 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.76, 0.64, 0.50]) {
      const encoded = canvas.toDataURL('image/jpeg', quality);
      if (encoded.length < 460_000) return encoded;
    }
    throw new Error('A foto é grande. Escolha uma imagem menor.');
  } finally {
    bitmap.close();
  }
}

export function ClientBlockModal({ onClose }) {
  const titleId = useId();
  const nameId = useId();
  const fileRef = useRef(null);
  const queryClient = useQueryClient();
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });
  const { state: system } = useSystem();
  const grab = useScrollGrab();
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState([]);
  const [target, setTarget] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [form, setForm] = useState(() => ({ ...localDateTime(), kind: '', location: '', reason: '', duration: '', report: '', actionTaken: '' }));
  const [searched, setSearched] = useState(false);
  const [success, setSuccess] = useState(false);
  const nfcEnabled = Boolean(system.settings?.nfcEnabled);

  const lookup = useMutation({
    mutationFn: async ({ query: input, method }) => (await api.post('/client-blocks/lookup', { query: input, method })).data.matches,
    onSuccess: (found, variables) => {
      setMatches(found);
      setSearched(true);
      if (variables.method === 'nfc' && found.length === 1) setTarget(found[0]);
    }
  });
  const save = useMutation({
    mutationFn: async (data) => (await api.post('/client-blocks', data)).data,
    onSuccess: () => {
      setPhoto(null);
      setSuccess(true);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });
  const reader = useNfcReader({
    enabled: nfcEnabled && !target && !success,
    onRead: (scanned) => lookup.mutate({ query: scanned, method: 'nfc' })
  });

  useEffect(() => {
    const opener = document.activeElement;
    modalRef.current?.querySelector('header button')?.focus();
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); };
  }, [modalRef]);

  function close() {
    if (save.isPending) return;
    reader.stopScanning();
    triggerClose();
  }

  function onKeys(event) {
    if (event.key === 'Escape') {
      if (event.target instanceof Element && CSS.supports('selector(:open)') && event.target.matches('select:open')) return;
      if (event.target.closest('.glass-date-field')) return;
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = Array.from(modalRef.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]') || [])
      .filter((node) => node.getClientRects().length);
    if (!controls.length || document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  }

  function set(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function search() {
    if (lookup.isPending || query.trim().length < 3) return;
    reader.stopScanning();
    reader.setReaderError('');
    lookup.mutate({ query: query.trim(), method: 'manual' });
  }

  async function selectPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setReadingPhoto(true);
    setPhotoError('');
    try {
      setPhoto(await preparePhoto(file));
    } catch (error) {
      setPhotoError(error.message || 'Não foi possível abrir a foto.');
    } finally {
      setReadingPhoto(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (!target || target.alreadyBlocked || save.isPending || readingPhoto) return;
    const date = new Date(form.day + 'T' + form.time);
    if (!Number.isFinite(date.getTime())) return;
    save.mutate({
      targetType: target.targetType, targetId: target.id, checkInId: target.checkInId, incidentKind: form.kind,
      occurredAt: date.toISOString(), location: form.location, reason: form.reason,
      report: form.report, actionTaken: form.actionTaken, photo,
      blockDurationDays: form.duration === 'INDEFINITE' ? null : Number(form.duration)
    });
  }

  const lookupError = lookup.error?.response?.data?.error || reader.readerError;
  const ready = target && !target.alreadyBlocked && form.kind && form.day && form.time && form.location.trim() &&
    form.reason.trim() && form.duration && form.report.trim().length >= 10;
  const disabled = save.isPending || success;

  return (
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50"
      onClick={(event) => { if (event.target === backdropRef.current) close(); }}>
      <div ref={modalRef} className="operation-window relative w-full min-w-0 lost-window" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeys}>
        <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>
          <OperationHeader titleId={titleId} title="Bloquear cliente" subtitle="Registre a ocorrência para análise da gerência." onClose={close} />
          {success ? (
            <div className="flex flex-col items-center justify-center gap-3 p-5 text-center h-full" role="status">
              <CheckCircle2 className="text-success" size={30} aria-hidden="true" />
              <strong>Solicitação enviada</strong>
              <p className="text-sm text-work-muted">Nenhum bloqueio foi aplicado. Você receberá a decisão nas notificações.</p>
              <button type="button" className="btn-secondary" onClick={close}>Fechar</button>
            </div>
          ) : (
            <form className="lost-form menu-form" onSubmit={submit}>
              <div {...grab} className="lost-form-scroll" tabIndex={0} aria-label="Dados da ocorrência">
                <div className="grid gap-3">
                  <section className="lost-work" aria-label="Identificação do cliente">
                    <div className="lost-photo">
                      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} hidden />
                      {photo ? <>
                        <img alt="Foto anexada à ocorrência" src={photo} />
                        <div className="lost-photo-actions">
                          <button type="button" className="voucher-secondary" disabled={disabled || readingPhoto} onClick={() => fileRef.current?.click()}>Trocar foto</button>
                          <button type="button" className="operation-close" aria-label="Remover foto" disabled={disabled || readingPhoto} onClick={() => setPhoto(null)}>
                            <X size={17} aria-hidden="true" />
                          </button>
                        </div>
                      </> : <button type="button" className="lost-photo-placeholder" disabled={disabled || readingPhoto}
                        onClick={() => fileRef.current?.click()}>
                        {readingPhoto ? <Loader2 className="animate-spin" size={24} aria-hidden="true" /> : <Camera size={24} aria-hidden="true" />}
                        <span>Anexar foto</span>
                      </button>}
                      <small className="text-center text-xs text-work-muted">Opcional. Não anexe documentos nem imagens íntimas.</small>
                      {photoError && <p role="alert" className="lost-error">{photoError}</p>}
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                      <label htmlFor={nameId} className="text-xs font-semibold text-work-muted">Nome do cliente</label>
                      <div className="flex min-w-0 items-center gap-2">
                        <NfcButton label={reader.isScanning ? 'Parar leitura NFC' : 'Buscar com NFC'} active={reader.isScanning}
                          busy={lookup.isPending} disabled={!nfcEnabled || Boolean(target) || disabled}
                          title={nfcEnabled ? 'Ler pulseira NFC' : 'NFC desativado nesta unidade'}
                          onClick={() => reader.isScanning ? reader.stopScanning() : void reader.startScanning()} />
                        <div className="history-search w-full min-w-0">
                          <input id={nameId} className="history-search-input" type="search" value={target ? target.name : query}
                            readOnly={Boolean(target)} disabled={disabled || lookup.isPending} placeholder="Nome, @usuário ou comanda"
                            onKeyDown={(event) => { if (event.key === 'Enter' && !target) { event.preventDefault(); search(); } }}
                            onChange={(event) => { setQuery(event.target.value); setMatches([]); setSearched(false); }} />
                          {target ? <button type="button" className="history-clear" aria-label="Trocar cliente" disabled={disabled}
                            onClick={() => { setTarget(null); setMatches([]); setSearched(false); setQuery(''); lookup.reset(); }}>
                            <X size={16} aria-hidden="true" />
                          </button> : <button type="button" className="history-clear" aria-label="Buscar cliente"
                            disabled={disabled || lookup.isPending || query.trim().length < 3} onClick={search}>
                            <Search size={17} aria-hidden="true" />
                          </button>}
                        </div>
                      </div>
                      {reader.isScanning && <span className="text-xs text-work-muted" role="status">Aproxime a pulseira do leitor.</span>}
                      {lookupError && <p role="alert" className="lost-error">{lookupError}</p>}
                      {target ? <>
                        {target.username && <p className="text-xs text-work-muted">@{target.username}</p>}
                        {target.alreadyBlocked && <p className="lost-error" role="status">Este cliente já está bloqueado.</p>}
                      </> : matches.length > 0 ? <ul className="grid gap-1.5">
                        {matches.map((item) => <li key={item.targetType + item.id}>
                          <button type="button" className="btn-secondary w-full justify-between min-w-0" onClick={() => setTarget(item)}>
                            <span className="truncate">{item.name}</span>
                            <span className="text-xs shrink-0">{item.username ? '@' + item.username : item.comandaCode}</span>
                          </button>
                        </li>)}
                      </ul> : searched && !lookup.isPending && <p className="text-xs text-work-muted">Nenhuma conta ou comanda localizada.</p>}
                      <div className="block-identification-time">
                        <GlassDatePicker label="Data" value={form.day} required onChange={(value) => set('day', value)} />
                        <label className="lost-field">
                          <span>Hora</span>
                          <input className="pos-input" type="time" required value={form.time} onChange={(event) => set('time', event.target.value)} />
                        </label>
                      </div>
                      <div className="block-reason-period">
                        <label className="lost-field">
                          <span>Motivo do bloqueio</span>
                          <input className="pos-input" required maxLength={160} value={form.reason} onChange={(event) => set('reason', event.target.value)} />
                        </label>
                        <label className="lost-field">
                          <span>Período</span>
                          <select className="pos-input glass-select" required value={form.duration} onChange={(event) => set('duration', event.target.value)}>
                            <option value="">Selecionar</option>
                            <option value="15">15 dias</option>
                            <option value="30">30 dias</option>
                            <option value="INDEFINITE">Indeterminado</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  </section>
                  <section className="lost-work block-incident-fields" aria-label="Detalhes da ocorrência">
                    <label className="lost-field">
                      <span>Tipo de ocorrência</span>
                      <select className="pos-input glass-select" required value={form.kind} onChange={(event) => set('kind', event.target.value)}>
                        <option value="">Selecione</option>
                        {kinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                    <label className="lost-field">
                      <span>Local</span>
                      <input className="pos-input" required maxLength={120} value={form.location} onChange={(event) => set('location', event.target.value)} placeholder="Ex.: Recepção" />
                    </label>
                    <label className="lost-field sm:col-span-2">
                      <span>Relato da ocorrência</span>
                      <textarea className="pos-input resize-none h-24!" required minLength={10} maxLength={1800} value={form.report}
                        placeholder="Descreva o que aconteceu, sem incluir informações pessoais desnecessárias."
                        onChange={(event) => set('report', event.target.value)} />
                    </label>
                    <label className="lost-field sm:col-span-2">
                      <span>Medidas tomadas (opcional)</span>
                      <textarea className="pos-input resize-none h-16!" maxLength={180} value={form.actionTaken}
                        onChange={(event) => set('actionTaken', event.target.value)} placeholder="Ex.: Supervisão acionada" />
                    </label>
                    {save.isError && <p role="alert" className="lost-error sm:col-span-2">{save.error.response?.data?.error || 'Não foi possível enviar a ocorrência.'}</p>}
                  </section>
                </div>
              </div>
              <button type="submit" className="btn-primary modal-confirm-float" disabled={!ready || disabled || readingPhoto}>
                {save.isPending ? 'Enviando…' : 'Solicitar bloqueio'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
