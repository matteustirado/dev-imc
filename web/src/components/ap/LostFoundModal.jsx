import { useEffect } from 'react';
import { X, ArrowLeft, Plus } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useAuth } from '../../contexts/AuthContext';
import { useLostFound, getInitialLostFoundForm } from './useLostFound';
import { LostFoundList } from './LostFoundList';
import { LostFoundForm } from './LostFoundForm';

export function LostFoundModal({ originRect, onClose }) {
  const { user } = useAuth();
  const canDelete = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(user?.role);

  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state, actions, mutations } = useLostFound();
  const { items, isLoading, viewMode, formData, error } = state;
  const isFormActive = viewMode === 'form';

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (isFormActive) {
          e.preventDefault();
          e.stopPropagation();
          actions.setViewMode('list');
        } else {
          e.stopPropagation();
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isFormActive, triggerClose, actions]);

  const handleCreateNew = () => {
    actions.setFormData(getInitialLostFoundForm());
    actions.setError('');
    actions.setViewMode('form');
  };

  const handleEdit = (item) => {
    actions.setFormData({ ...getInitialLostFoundForm(), ...item });
    actions.setError('');
    actions.setViewMode('form');
  };

  const handleSave = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    mutations.saveMutation.mutate(formData);
  };

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl transition-all duration-500 ease-out"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.04)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 z-20">
            <div className="flex items-center gap-5">
              {isFormActive ? (
                <button type="button" onClick={() => actions.setViewMode('list')} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                  <ArrowLeft size={18} strokeWidth={2.5} />
                </button>
              ) : (
                <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                  <X size={18} strokeWidth={2.5} />
                </button>
              )}
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">
                  {isFormActive ? (formData.id ? 'Editar Registro' : 'Registrar Item Encontrado') : 'Achados e Perdidos'}
                </h1>
                <p className="text-xs opacity-60 mt-0.5">Gestão de pertences esquecidos pelos clientes.</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {!isFormActive && (
                <button type="button" onClick={handleCreateNew} className="btn-primary h-10! px-5! rounded-xl! shadow-md text-[13px]! whitespace-nowrap">
                  <Plus size={16} /> Novo Achado
                </button>
              )}
              <div className="hidden md:flex flex-col items-end border-l border-current/10 pl-6">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Status</span>
                <span className="text-sm font-bold text-ink tabular">
                  {items.filter((i) => i.status === 'stored').length} Guardados
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative">
            <div className={`absolute inset-0 flex flex-col p-8 transition-all duration-300 ease-out ${!isFormActive ? 'translate-x-0 opacity-100 z-10' : '-translate-x-8 opacity-0 pointer-events-none'}`}>
              <LostFoundList
                items={items}
                isLoading={isLoading}
                error={error}
                canDelete={canDelete}
                onEdit={handleEdit}
                onReturn={(id) => mutations.returnItemMutation.mutate(id)}
                isReturnPending={mutations.returnItemMutation.isPending}
                onDelete={(id) => mutations.deleteMutation.mutate(id)}
                isDeletePending={mutations.deleteMutation.isPending}
              />
            </div>

            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${isFormActive ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'}`}>
              <LostFoundForm
                formData={formData}
                setFormData={actions.setFormData}
                onSave={handleSave}
                isPending={mutations.saveMutation.isPending}
                error={error}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}