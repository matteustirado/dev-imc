import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useEffect, useId, useRef } from 'react';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useLostFound, getInitialLostFoundForm } from './useLostFound';
import { LostFoundList } from './LostFoundList';
import { LostFoundForm } from './LostFoundForm';

export function LostFoundModal({ onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });
  const { state, actions, mutations } = useLostFound();
  const { items, isLoading, isError, refetch, viewMode, formData, error } = state;
  const titleId = useId();
  const backRef = useRef(null);
  const newRef = useRef(null);
  const isForm = viewMode === 'form';
  const saving = mutations.saveMutation.isPending;
  const stored = items.filter((item) => item.status === 'stored').length;

  useEffect(() => {
    const opener = document.activeElement;
    backRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (isForm) backRef.current?.focus({ preventScroll: true });
  }, [isForm]);

  function back() {
    if (saving) return;
    actions.setError('');
    actions.setViewMode('list');
    backRef.current?.focus({ preventScroll: true });
  }

  function openForm(item) {
    actions.setError('');
    actions.setFormData({ ...getInitialLostFoundForm(), ...item });
    actions.setViewMode('form');
  }

  function handleKey(event) {
    if (event.key === 'Escape' && isForm) {
      if (event.target instanceof Element && event.target.matches('.glass-select') &&
        CSS.supports('selector(:open)') && event.target.matches(':open')) return;
      event.preventDefault();
      event.stopPropagation();
      back();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = Array.from(modalRef.current?.querySelectorAll(
      'button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), [tabindex="0"]'
    ) ?? []).filter((element) => element.getClientRects().length);
    if (!controls.length || document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  }

  function save(event) {
    event.preventDefault();
    if (saving) return;
    actions.setError('');
    mutations.saveMutation.mutate(formData, {
      onSuccess: () => requestAnimationFrame(() => newRef.current?.focus({ preventScroll: true }))
    });
  }

  return (
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50"
      onClick={(event) => { if (event.target === backdropRef.current && !saving) triggerClose(); }}
    >
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={handleKey}
        className="operation-window lost-window relative w-full min-w-0"
      >
        <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>
          <header className="operation-header lost-header">
            <button ref={backRef} type="button" className="operation-close cursor-pointer"
              aria-label={isForm ? 'Voltar para a lista' : 'Fechar Achados e Perdidos'}
              disabled={saving} onClick={isForm ? back : triggerClose}
            >
              {isForm ? <ArrowLeft size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
            </button>
            <div className="min-w-0">
              <h1 id={titleId} className="operation-title">{isForm ? (formData.id ? 'Editar achado' : 'Novo achado') : 'Achados e Perdidos'}</h1>
              {!isForm && !isLoading && !isError && <p className="operation-subtitle">{stored} {stored === 1 ? 'item guardado' : 'itens guardados'}</p>}
            </div>
            {!isForm && <button ref={newRef} type="button" onClick={() => openForm(null)} aria-label="Novo achado" title="Novo achado" className="btn-primary lost-new">
              <Plus size={16} aria-hidden="true" /><span className="workspace-action-label">Novo achado</span>
            </button>}
            <ModuleChatButton />
          </header>

          <div className={isForm ? 'hidden' : 'lost-list-host'}>
            <LostFoundList items={items} isLoading={isLoading} isError={isError} onRetry={refetch} error={error}
              onEdit={openForm}
              onReturn={(id) => mutations.returnItemMutation.mutate(id)}
              isReturnPending={mutations.returnItemMutation.isPending}
            />
          </div>
          {isForm && <LostFoundForm formData={formData} setFormData={actions.setFormData}
            onSave={save} isPending={saving} error={error}
          />}
        </div>
      </div>
    </div>
  );
}
