import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useClose } from './useClose';
import { CloseCanvas } from './CloseCanvas';
import { CloseCommand, CloseFooter } from './CloseCommand';
import { CloseConfirmation } from './CloseConfirmation';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';

export function CloseModal({ unitId, initialTab, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });
  const closeLogic = useClose(unitId, triggerClose);
  const { state, actions, mutations } = closeLogic;
  const titleId = useId();
  const dismissRef = useRef(null);
  const confirmationRef = useRef(null);
  const reviewTriggerRef = useRef(null);
  const showingConfirmation = Boolean(state.showCloseConfirm || state.confirmationData);
  const completed = Boolean(state.confirmationData);

  useEffect(() => {
    const opener = document.activeElement;
    dismissRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (showingConfirmation) {
      confirmationRef.current?.querySelector('[data-initial-focus]')?.focus({ preventScroll: true });
    } else if (reviewTriggerRef.current) {
      reviewTriggerRef.current.focus({ preventScroll: true });
      reviewTriggerRef.current = null;
    }
  }, [showingConfirmation, completed]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (!showingConfirmation && modalRef.current?.querySelector('[data-close-subpanel="true"]')) return;
        e.preventDefault();
        e.stopPropagation();
        if (showingConfirmation) {
          if (!completed && !mutations.closeMutation.isPending) actions.setShowCloseConfirm(false);
        } else {
          triggerClose();
        }
        return;
      }

      if (e.key !== 'Tab') return;
      const dialog = showingConfirmation ? confirmationRef.current : modalRef.current;
      if (!dialog) return;
      const controls = Array.from(dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'))
        .filter((element) => element.tabIndex >= 0 && element.getClientRects().length && !element.closest('[inert]'));
      const first = controls[0];
      const last = controls[controls.length - 1];
      const current = document.activeElement;
      if (!first) {
        e.preventDefault();
        dialog.focus();
      } else if (!controls.includes(current) || (e.shiftKey ? current === first : current === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [actions.setShowCloseConfirm, completed, modalRef, mutations.closeMutation.isPending, showingConfirmation, triggerClose]);

  const companyName = state.company?.name || state.unitSettings?.companyName || 'Unidade Ativa';
  const shiftLabel = state.shift?.shortCode ? `Turno #${state.shift.shortCode}` : 'Turno Atual';

  return (
    <div
      ref={backdropRef}
      className="close-viewport fixed inset-0 z-50 grid min-w-0 place-items-center bg-black/70 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === backdropRef.current && !showingConfirmation) triggerClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal={showingConfirmation ? undefined : true}
        aria-labelledby={titleId}
        inert={showingConfirmation ? '' : undefined}
        tabIndex={-1}
        className="surface-glass-dense close-window relative w-full max-w-6xl min-w-0 rounded-3xl md:rounded-4xl overflow-hidden"
      >
        <div ref={contentRef} className="close-shell h-full min-h-0 min-w-0" style={{ opacity: 0 }}>
          <header className="close-header flex items-center gap-3 border-b border-solid-border px-3 py-3 sm:px-6 md:py-4">
            <button ref={dismissRef} type="button" onClick={triggerClose} aria-label="Fechar fechamento de caixa" className="btn-secondary close-secondary size-11! p-0! shrink-0">
              <X size={18} strokeWidth={2.5} />
            </button>
            <div className="min-w-0 flex-1">
              <h1 id={titleId} className="text-base sm:text-xl font-bold tracking-tight leading-tight">Fechamento de Caixa</h1>
              <p className="text-xs sm:text-sm text-work-muted mt-0.5 wrap-anywhere">{shiftLabel} · {companyName}</p>
            </div>
            <span className="hidden sm:inline text-xs font-semibold text-work-muted shrink-0">Em andamento</span>
          </header>

          <div className="close-body surface-work min-h-0 min-w-0">
            <div className="close-scroll min-h-0 min-w-0">
              <div className="close-grid min-w-0 gap-4 p-3 sm:p-5 lg:p-6" data-close-scroll>
                <CloseCanvas closeLogic={closeLogic} initialTab={initialTab} />
                <CloseCommand closeLogic={closeLogic} />
              </div>
            </div>
            <CloseFooter closeLogic={closeLogic} reviewTriggerRef={reviewTriggerRef} />
          </div>
        </div>
      </div>

      <CloseConfirmation closeLogic={closeLogic} dialogRef={confirmationRef} />
    </div>
  );
}
