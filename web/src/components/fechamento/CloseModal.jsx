import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useClose } from './useClose';
import { CloseCanvas } from './CloseCanvas';
import { CloseCommand } from './CloseCommand';
import { CloseConfirmation } from './CloseConfirmation';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';

export function CloseModal({ unitId, originRect, initialTab, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const closeLogic = useClose(unitId, triggerClose);
  const { state } = closeLogic;

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (state.showCloseConfirm || state.confirmationData) return;
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [state.showCloseConfirm, state.confirmationData, triggerClose]);

  const companyName = state.company?.name || state.unitSettings?.companyName || 'Unidade Ativa';
  const shiftLabel = state.shift?.shortCode ? `Turno #${state.shift.shortCode}` : 'Turno Atual';

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 grid place-items-center p-3 md:p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === backdropRef.current && !state.confirmationData) triggerClose();
      }}
    >
      <CloseConfirmation closeLogic={closeLogic} />

      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[92vh] md:h-[90vh] rounded-3xl md:rounded-4xl flex flex-col overflow-hidden"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-4 md:px-8 py-4 md:py-5 border-b border-current/10 bg-current/5 shrink-0 gap-3">
            <div className="flex items-center gap-3 md:gap-5 min-w-0">
              <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0">
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg md:text-xl font-bold tracking-tight leading-tight truncate">Fechamento de Caixa</h1>
                <p className="text-xs opacity-60 mt-0.5 truncate">
                  Declare os valores físicos e retiradas do {shiftLabel} · {companyName}
                </p>
              </div>
            </div>

            <div className="hidden md:flex flex-col items-end shrink-0">
              <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Status</span>
              <span className="text-sm font-bold text-warning tabular">Em Andamento</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 p-4 md:p-8 flex flex-col lg:grid lg:grid-cols-[1fr_380px] gap-5 lg:gap-8 overflow-y-auto lg:overflow-hidden no-scrollbar">
            <CloseCanvas closeLogic={closeLogic} initialTab={initialTab} />
            <CloseCommand closeLogic={closeLogic} />
          </div>

        </div>
      </div>
    </div>
  );
}