import { useState, useEffect } from 'react';
import { X, ArrowLeft, Settings2 } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useLockers } from './useLockers';
import { LockerGridConfig } from './LockerGridConfig';
import { LockerTierConfig } from './LockerTierConfig';

export function LockerManagerModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const lockerHook = useLockers();
  const [viewMode, setViewMode] = useState('grid');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (viewMode === 'config') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setViewMode('grid');
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [viewMode]);

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 grid place-items-center p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-[calc(100vw-48px)] max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.03)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-5">
              {viewMode === 'config' ? (
                <button type="button" onClick={() => setViewMode('grid')} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                  <ArrowLeft size={18} strokeWidth={2.5} />
                </button>
              ) : (
                <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                  <X size={18} strokeWidth={2.5} />
                </button>
              )}

              <div>
                <h1 className="text-xl font-bold tracking-tight leading-tight">
                  {viewMode === 'grid' ? 'Gestão de Armários' : 'Medidas & Valores'}
                </h1>
                <p className="text-xs opacity-60 mt-0.5">
                  {viewMode === 'grid' ? 'Mapeamento, manutenção e organização física' : 'Configuração global de tamanhos e preços adicionais'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-6">
              {viewMode === 'grid' && (
                <button
                  onClick={() => setViewMode('config')}
                  className="hidden md:flex h-9 px-4 rounded-full surface-solid hover:border-accent hover:text-accent font-semibold text-xs transition-colors items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Settings2 size={14} strokeWidth={2.5} /> Alterar Configurações
                </button>
              )}
              <div className="hidden md:flex flex-col items-end">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Operação</span>
                <span className="text-sm font-bold text-accent tabular">Gestão de Malha</span>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-hidden relative">
            <div className={`absolute inset-0 transition-all duration-300 ease-out p-8 ${viewMode === 'config' ? '-translate-x-8 opacity-0 pointer-events-none' : 'translate-x-0 opacity-100 z-10'}`}>
              <LockerGridConfig
                lockerHook={lockerHook}
                onOpenConfig={() => setViewMode('config')}
              />
            </div>

            <div className={`absolute inset-0 transition-all duration-300 ease-out p-8 ${viewMode === 'config' ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'}`}>
              <LockerTierConfig lockerHook={lockerHook} />
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}