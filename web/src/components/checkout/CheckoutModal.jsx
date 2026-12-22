import { useEffect, useId, useRef, useState } from 'react';
import { printOperationalReceipt } from '../common/directPrint';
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
  buildCheckoutReceiptDocument,
  companyLogoForPrint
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
  const latestPrint = useRef(null);
  const [printMessage, setPrintMessage] = useState('');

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
    const snapshot = state.confirmationData;
    if (!snapshot || latestPrint.current === snapshot.checkoutId) return;
    latestPrint.current = snapshot.checkoutId;
    setPrintMessage('Solicitando impressão…');
    void printOperationalReceipt((width) => buildCheckoutReceiptDocument(snapshot, state.unitSettings, width), {
      logo:companyLogoForPrint(snapshot.company, state.unitSettings),
      requestKey:snapshot.checkoutId ? 'checkout:' + snapshot.checkoutId : undefined
    }).then((result) => {
      if (latestPrint.current === snapshot.checkoutId) {
        setPrintMessage(result.ok ? (result.station ? 'Encaminhado à fila: ' + result.station : 'Impressão solicitada.') : result.message);
      }
    });
  }, [state.confirmationData, state.unitSettings]);

  return (
    <div
      ref={backdropRef}
      className="operation-viewport fixed inset-0 z-50"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <CheckoutConfirmation checkout={checkout} printMessage={printMessage} />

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
            floatingAction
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