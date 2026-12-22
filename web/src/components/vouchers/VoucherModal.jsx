import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useEffect, useId, useRef } from 'react';
import { X, ArrowLeft, Plus } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useVoucher, INITIAL_VOUCHER_FORM } from './useVoucher';
import { VoucherList } from './VoucherList';
import { VoucherForm } from './VoucherForm';

export function VoucherModal({ onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });
  const titleId = useId();
  const dismiss = useRef(null);
  const { state, actions, mutations } = useVoucher();
  const { vouchers, pendingChildren, menuItems, isLoading, viewMode, formData, errorMsg } = state;
  const isFormActive = viewMode === 'form';

  useEffect(() => {
    const opener = document.activeElement;
    dismiss.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  function backToList() {
    actions.setErrorMsg('');
    actions.setViewMode('list');
    dismiss.current?.focus({ preventScroll: true });
  }

  function handleKey(event) {
    if (event.key === 'Escape' && isFormActive) {
      if (event.target instanceof Element && event.target.matches('.glass-select') && CSS.supports('selector(:open)') && event.target.matches(':open')) return;
      event.preventDefault();
      event.stopPropagation();
      backToList();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = Array.from(modalRef.current?.querySelectorAll(
      'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, [tabindex="0"]'
    ) ?? []).filter((element) => element.getClientRects().length);
    if (!controls.length || document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  }

  function handleCreateNew() {
    actions.setFormData(INITIAL_VOUCHER_FORM);
    actions.setErrorMsg('');
    actions.setViewMode('form');
    dismiss.current?.focus({ preventScroll: true });
  }

  function handleEdit(voucher) {
    actions.setFormData({
      ...INITIAL_VOUCHER_FORM,
      ...voucher,
      rules: { ...INITIAL_VOUCHER_FORM.rules, ...voucher.rules }
    });
    actions.setErrorMsg('');
    actions.setViewMode('form');
    dismiss.current?.focus({ preventScroll: true });
  }

  function handleSave(event) {
    event.preventDefault();
    if (mutations.saveMutation.isPending || !formData.name?.trim() ||
      (formData.triggerMode !== 'AUTOMATIC' && !formData.code?.trim())) return;
    actions.setErrorMsg('');
    mutations.saveMutation.mutate(formData);
  }

  return (
    <div
      ref={backdropRef}
      className="operation-viewport fixed inset-0 z-50"
      onClick={(event) => { if (event.target === backdropRef.current) triggerClose(); }}
    >
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={handleKey}
        className="operation-window voucher-window relative w-full min-w-0"
      >
        <div ref={contentRef} className="voucher-shell" style={{ opacity: 0 }}>
          <header className="operation-header voucher-header">
            <button
              ref={dismiss}
              type="button"
              aria-label={isFormActive ? 'Voltar para vouchers' : 'Fechar vouchers'}
              onClick={isFormActive ? backToList : triggerClose}
              className="operation-close cursor-pointer"
            >
              {isFormActive ? <ArrowLeft size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
            </button>
            <div className="min-w-0">
              <h1 id={titleId} className="operation-title">
                {isFormActive ? (formData.id ? 'Editar Voucher' : 'Novo Voucher') : 'Gestão de Vouchers'}
              </h1>
              {!isFormActive && (
                <p className="operation-subtitle">{vouchers.filter((voucher) => voucher.status === 'active').length} ativos</p>
              )}
            </div>
            {!isFormActive && (
              <button type="button" onClick={handleCreateNew} aria-label="Novo Voucher" title="Novo Voucher" className="btn-primary voucher-new">
                <Plus size={16} aria-hidden="true" /><span className="workspace-action-label">Novo Voucher</span>
              </button>
            )}
            <ModuleChatButton />
          </header>

          {isFormActive ? (
            <VoucherForm
              key={formData.id || 'new'}
              formData={formData}
              setFormData={actions.setFormData}
              onSave={handleSave}
              isPending={mutations.saveMutation.isPending}
              errorMsg={errorMsg}
              menuItems={menuItems}
            />
          ) : (
            <div className="voucher-list-wrap">
              {errorMsg && <p role="alert" className="text-danger text-sm mb-2">{errorMsg}</p>}
              <VoucherList
                vouchers={vouchers}
                pendingChildren={pendingChildren}
                isLoading={isLoading}
                onEdit={handleEdit}
                onToggleStatus={(id) => mutations.toggleStatusMutation.mutate(id)}
                onDelete={(id) => mutations.deleteMutation.mutate(id)}
                isTogglePending={mutations.toggleStatusMutation.isPending}
                isDeletePending={mutations.deleteMutation.isPending}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
