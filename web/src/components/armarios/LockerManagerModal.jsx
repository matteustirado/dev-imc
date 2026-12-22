import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useState, useEffect, useId } from 'react';
import { X, ArrowLeft, Settings2 } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useLockers } from './useLockers';
import { LockerGridConfig } from './LockerGridConfig';
import { LockerTierConfig } from './LockerTierConfig';

export function LockerManagerModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, { verticalInset:0, fluid:true });
  const lockerHook = useLockers();
  const titleId = useId();
  const [viewMode, setViewMode] = useState('grid');
  const configuring = viewMode === 'config';

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.key === 'Escape' || e.key === 'Esc') && configuring) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setViewMode('grid');
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [configuring]);

  return (
    <div
      ref={backdropRef}
      className="operation-viewport fixed inset-0 z-50"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="operation-window lockers-window relative w-full min-w-0"
      >
        <div ref={contentRef} className="operation-shell" style={{ opacity:0 }}>
          <header className="operation-header lockers-header">
            <button
              type="button"
              aria-label={configuring ? 'Voltar para Armários' : 'Fechar'}
              onClick={configuring ? () => setViewMode('grid') : triggerClose}
              className="btn-secondary operation-close"
            >
              {configuring ? <ArrowLeft size={18} strokeWidth={2.5} /> : <X size={18} strokeWidth={2.5} />}
            </button>
            <div className="lockers-header-info">
              <h1 id={titleId} className="operation-title">{configuring ? 'Medidas e valores' : 'Armários'}</h1>
              <p className="operation-subtitle">{configuring ? 'Tamanhos e adicionais no check-in' : 'Mapa, organização e manutenção'}</p>
            </div>
            {!configuring && (
              <button type="button" onClick={() => setViewMode('config')} className="btn-secondary lockers-header-action" aria-label="Medidas" title="Medidas">
                <Settings2 size={15} aria-hidden="true" />
                <span className="lockers-header-action-label">Medidas</span>
              </button>
            )}
            <ModuleChatButton />
          </header>
          <div className="lockers-body no-scrollbar" hidden={configuring}>
            <LockerGridConfig lockerHook={lockerHook} active={!configuring} onOpenConfig={() => setViewMode('config')} />
          </div>
          <div className="lockers-body no-scrollbar" hidden={!configuring}>
            <LockerTierConfig lockerHook={lockerHook} active={configuring} />
          </div>
        </div>
      </div>
    </div>
  );
}
