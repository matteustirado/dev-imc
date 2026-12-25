import { useState, useRef } from 'react';
import { Sparkles, Send, Loader2, CheckCircle2, Globe, Building2 } from 'lucide-react';
import { useDevReleaseNotes } from '../notificacoes/useNotifications';

const TARGET_ROLE_OPTIONS = [
  { value: 'ATTENDANT', label: 'Atendente Soft' },
  { value: 'BARMAN', label: 'Barman' },
  { value: 'RECEPTION', label: 'Recepção' },
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'ADMIN', label: 'Gerente' },
  { value: 'DEVELOPER', label: 'DEV' }
];

function usePanelDragScroll() {
  const ref = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, button, select, textarea, label')) return;
    if (!ref.current) return;
    drag.current.isDown = true;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = ref.current.scrollTop;
    ref.current.style.cursor = 'grabbing';
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerUp = (e) => {
    if (!drag.current.isDown) return;
    drag.current.isDown = false;
    if (ref.current) ref.current.style.cursor = 'grab';
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onPointerMove = (e) => {
    if (!drag.current.isDown || !ref.current) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    ref.current.scrollTop = drag.current.scrollTop - walk;
  };

  return {
    ref,
    dragProps: {
      onPointerDown,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onPointerMove
    }
  };
}

export function DevReleaseNotesPanel({ active = true }) {
  const { notes, isLoading, publishNote, isPublishing, publishError } = useDevReleaseNotes(active);

  const [version, setVersion] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [scope, setScope] = useState('unit');
  const [severity, setSeverity] = useState('RELEASE');
  const [targetRoles, setTargetRoles] = useState(TARGET_ROLE_OPTIONS.map((r) => r.value));
  const [successMsg, setSuccessMsg] = useState('');

  const formScroll = usePanelDragScroll();
  const historyScroll = usePanelDragScroll();

  const toggleRole = (roleValue) => {
    setTargetRoles((prev) =>
      prev.includes(roleValue)
        ? prev.filter((r) => r !== roleValue)
        : [...prev, roleValue]
    );
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!title.trim() || !body.trim() || targetRoles.length === 0 || isPublishing) return;

    setSuccessMsg('');
    if(!window.confirm(scope==='all'?'Enviar comunicado aos cargos selecionados em todas as unidades?':'Enviar comunicado aos cargos selecionados nesta unidade?'))return;
    try {
      await publishNote({
        version: version.trim(),
        title: title.trim(),
        body: body.trim(),
        scope,
        severity,
        targetRoles
      });
      setVersion('');
      setTitle('');
      setBody('');
      setSuccessMsg('Nota de atualização enviada com sucesso para as notificações.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch {
      setSuccessMsg('');
    }
  };

  const pillClass = (selected) =>
    `border transition-all cursor-pointer ${
      selected
        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
    }`;

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-6 min-h-0 overflow-hidden">

      <form onSubmit={handlePublish} className="surface-solid rounded-3xl border border-solid-border-strong flex flex-col min-h-0 overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-solid-border px-6 py-4 shrink-0 bg-solid-panel/50">
          <Sparkles size={17} className="text-accent shrink-0" />
          <div className="flex flex-col min-w-0">
            <h3 className="text-sm font-bold text-ink">Publicar Nota de Atualização</h3>
            <span className="text-[11px] text-ink-muted">Dispara em tempo real para o sino de notificações dos usuários selecionados.</span>
          </div>
        </div>

        <div
          ref={formScroll.ref}
          {...formScroll.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-6 flex flex-col gap-5 cursor-grab active:cursor-grabbing select-none"
        >
          <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-4 shrink-0">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">Versão (Opcional)</label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="Ex: v1.4.0"
                className="pos-input h-11 font-mono font-bold"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">Título do Aviso</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Novo Chat Interno e Confirmação de Sangria"
                className="pos-input h-11 font-bold"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5 shrink-0">
            <label className="text-xs font-semibold text-ink-muted">Resumo das Novidades / Correções</label>
            <textarea
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Descreva o que mudou nesta atualização para a equipe..."
              className="pos-input h-36! py-3 resize-none text-sm font-medium leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 shrink-0">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-ink-muted">Alcance</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${pillClass(scope === 'all')}`}
                >
                  <Globe size={13} /> Todas
                </button>
                <button
                  type="button"
                  onClick={() => setScope('unit')}
                  className={`h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${pillClass(scope === 'unit')}`}
                >
                  <Building2 size={13} /> Esta Unidade
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-ink-muted">Destaque</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'RELEASE', label: 'Novidade' },
                  { id: 'INFO', label: 'Aviso' },
                  { id: 'WARNING', label: 'Importante' }
                ].map((sev) => (
                  <button
                    key={sev.id}
                    type="button"
                    onClick={() => setSeverity(sev.id)}
                    className={`h-10 rounded-xl text-[11px] font-semibold ${pillClass(severity === sev.id)}`}
                  >
                    {sev.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 shrink-0">
            <label className="text-xs font-semibold text-ink-muted">Cargos Destinatários</label>
            <div className="flex flex-wrap gap-2">
              {TARGET_ROLE_OPTIONS.map((opt) => {
                const selected = targetRoles.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleRole(opt.value)}
                    className={`px-3.5 h-9 rounded-xl text-xs font-semibold ${pillClass(selected)}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {publishError && (
            <div className="px-4 py-3 rounded-xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
              {publishError}
            </div>
          )}

          {successMsg && (
            <div className="px-4 py-3 rounded-xl bg-success-soft border border-success/30 text-success text-xs font-bold flex items-center gap-2 shrink-0">
              <CheckCircle2 size={15} /> {successMsg}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-solid-border bg-solid-panel/50 shrink-0">
          <button
            type="submit"
            disabled={!title.trim() || !body.trim() || targetRoles.length === 0 || isPublishing}
            className="btn-primary w-full h-12! rounded-2xl! text-sm! font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            {isPublishing ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            Disparar Notificação de Atualização
          </button>
        </div>
      </form>

      <div className="surface-solid rounded-3xl border border-solid-border-strong flex flex-col min-h-0 overflow-hidden">
        <div className="px-6 py-4 border-b border-solid-border shrink-0 bg-solid-panel/50">
          <h3 className="text-sm font-bold text-ink">Histórico de Notas Publicadas</h3>
          <span className="text-[11px] text-ink-muted">{notes.length} comunicado(s) enviados</span>
        </div>

        <div
          ref={historyScroll.ref}
          {...historyScroll.dragProps}
          className="flex-1 overflow-y-auto no-scrollbar p-5 flex flex-col gap-3 min-h-0 cursor-grab active:cursor-grabbing select-none"
        >
          {isLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 size={22} className="animate-spin text-accent" />
            </div>
          ) : notes.length === 0 ? (
            <div className="py-12 text-center text-xs font-semibold text-ink-muted opacity-60">
              Nenhuma nota de atualização publicada ainda.
            </div>
          ) : (
            notes.map((note) => (
              <div key={note.id} className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs font-bold text-ink truncate">{note.title}</strong>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-solid-card border border-solid-border text-ink-muted shrink-0">
                    {note.recipientsCount} envios
                  </span>
                </div>
                <p className="text-xs text-ink-muted leading-relaxed whitespace-pre-line wrap-break-word">{note.body}</p>
                <div className="flex items-center justify-between text-[10px] font-semibold text-ink-muted/70 mt-1">
                  <span>{note.unitName} · {note.createdByName}</span>
                  <span className="tabular-nums">
                    {new Date(note.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

    </div>
  );
}