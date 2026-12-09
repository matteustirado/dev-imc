import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useCheckout } from './useCheckout';
import { CheckoutCanvas } from './CheckoutCanvas';
import { CheckoutCommand } from './CheckoutCommand';
import { CheckoutConfirmation } from './CheckoutConfirmation';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import {
  getSavedThermalPaperWidth,
  buildCheckoutReceiptText,
  printThermalDocument
} from '../common/thermalPrinter';

export function CheckoutModal({ unitId, originRect, onClose }) {
  const { data: shift } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => {
      const response = await api.get('/shifts/current');
      return response.data.shift;
    },
    staleTime: 15000
  });
  const checkout = useCheckout(unitId, shift?.id);
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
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
    const receiptText = buildCheckoutReceiptText(state.confirmationData, state.unitSettings, paperWidth);
    printThermalDocument(receiptText, paperWidth);
  }, [state.confirmationData, state.unitSettings]);

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <CheckoutConfirmation checkout={checkout} onClose={triggerClose} />

      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-5">
              <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
              <div>
                <h1 className="text-xl font-bold tracking-tight leading-tight">Checkout</h1>
                <p className="text-xs opacity-60 mt-0.5">
                  Fechamento de Conta · {state.unitSettings?.companyName || 'Unidade Ativa'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 p-8 grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 overflow-hidden">
            <CheckoutCanvas checkout={checkout} />
            <CheckoutCommand checkout={checkout} />
          </div>

        </div>
      </div>
    </div>
  );
}