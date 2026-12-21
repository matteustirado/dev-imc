import { useEffect, useId } from 'react';
import { OperationHeader, OperationLayout } from '../common/OperationLayout';
import { formatCurrency } from '../checkin/useCheckIn';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useCheckout } from './useCheckout';
import { CheckoutCanvas } from './CheckoutCanvas';
import { CheckoutCommand } from './CheckoutCommand';
import { CheckoutConfirmation } from './CheckoutConfirmation';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import {
  getSavedThermalPaperWidth,
  buildCheckoutReceiptDocument,
  companyLogoForPrint,
  printThermalDocument
} from '../common/thermalPrinter';

export function CheckoutModal({ unitId, onClose }) {
  const titleId = useId();
  const { data: shift } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => {
      const response = await api.get('/shifts/current');
      return response.data.shift;
    },
    staleTime: 15000
  });
  const checkout = useCheckout(unitId, shift?.id);
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });
  const { state } = checkout;

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [triggerClose]);

  useEffect(() => {
    if (!state.confirmationData) return;
    const paperWidth = getSavedThermalPaperWidth();
    const receiptText = buildCheckoutReceiptDocument(state.confirmationData, state.unitSettings, paperWidth);
    printThermalDocument(receiptText, paperWidth, { logo: companyLogoForPrint(state.confirmationData.company, state.unitSettings) });
  }, [state.confirmationData, state.unitSettings]);

  return (
    <div
      ref={backdropRef}
      className="operation-viewport fixed inset-0 z-50"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <CheckoutConfirmation checkout={checkout} onClose={triggerClose} />

      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby={titleId}
        aria-modal="true"
        className="operation-window relative w-full min-w-0"
      >
        <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>

          <OperationHeader
            titleId={titleId}
            title="Checkout"
            subtitle="Localize a comanda e confira o pagamento."
            onClose={triggerClose}
          />
          <OperationLayout
            summaryLabel="Extrato da conta"
            total={formatCurrency(state.grandTotal)}
            error={checkout.state.apiError}
            renderSummary={(dock) => <CheckoutCommand checkout={checkout} actionDock={dock} />}
          >
            <CheckoutCanvas checkout={checkout} />
          </OperationLayout>

        </div>
      </div>
    </div>
  );
}