import { useCallback, useState, useEffect, useId } from 'react';
import { OperationHeader, OperationLayout } from '../common/OperationLayout';
import { formatCurrency } from '../checkin/useCheckIn';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useCheckIn } from './useCheckIn';
import { CheckInCanvas } from './CheckInCanvas';
import { CheckInCommand } from './CheckInCommand';
import { CheckInConfirmation } from './CheckInConfirmation';
import { LockerMapModal } from '../armarios/LockerMapModal';
import { FullMenuModal } from '../cardapio/FullMenuModal';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';

export function CheckInModal({ unitId, onClose }) {
  const titleId = useId();
  const { data: shift } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => {
      const response = await api.get('/shifts/current');
      return response.data.shift;
    },
    staleTime: 15000
  });
  const checkIn = useCheckIn(unitId, shift?.id);
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });

  const [showMap, setShowMap] = useState(false);
  const [mapOriginRect, setMapOriginRect] = useState(null);

  const [menuInitialGroup, setMenuInitialGroup] = useState(null);
  const [menuOriginRect, setMenuOriginRect] = useState(null);

  const groupSize = checkIn.state.appliedVoucher?.effect?.admissionGroupSize;
  const phaseTitle = checkIn.state.groupStep ? `Pessoa ${checkIn.state.groupStep.stage} de ${checkIn.state.groupStep.total}` : groupSize > 1 ? `Pessoa 1 de ${groupSize}` : 'Novo Check-in';

  const closeCheckIn = useCallback(async () => {
    if (checkIn.mutations.launchMutation.isPending) return;
    if (await checkIn.actions.endGroup()) triggerClose();
  }, [checkIn.actions.endGroup, checkIn.mutations.launchMutation.isPending, triggerClose]);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (showMap || menuInitialGroup) return;
        e.stopPropagation();
        void closeCheckIn();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [showMap, menuInitialGroup, closeCheckIn]);

  return (
    <div
      ref={backdropRef}
      className="operation-viewport fixed inset-0 z-50"
      onClick={(e) => { if (e.target === backdropRef.current) void closeCheckIn(); }}
    >
      <CheckInConfirmation checkIn={checkIn} />

      {showMap && (
        <LockerMapModal
          originRect={mapOriginRect}
          onClose={() => {
            setShowMap(false);
            setMapOriginRect(null);
          }}
          onSelectLocker={checkIn.actions.selectSpecificLocker}
        />
      )}

      {menuInitialGroup && (
        <FullMenuModal
          initialGroup={menuInitialGroup}
          originRect={menuOriginRect}
          onClose={() => {
            setMenuInitialGroup(null);
            setMenuOriginRect(null);
          }}
          onConfirm={(localCart) => {
            checkIn.actions.mergeMenuSelection(localCart);
          }}
        />
      )}

      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby={titleId}
        aria-modal="true"
        className="operation-window relative w-full max-w-6xl min-w-0"
      >
        <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>

          <OperationHeader
            titleId={titleId}
            title={phaseTitle}
            subtitle={checkIn.state.nfcEnabled ? 'Identifique o cliente e vincule a pulseira.' : 'Identifique o cliente e vincule a comanda.'}
            status={checkIn.state.isGuestActive ? 'Em preenchimento' : 'Aguardando cliente'}
            onClose={closeCheckIn}
          />
          <OperationLayout
            summaryLabel="Comanda"
            total={formatCurrency(checkIn.state.grandTotal)}
            error={checkIn.state.apiError}
            renderSummary={(dock) => <CheckInCommand checkIn={checkIn} actionDock={dock} />}
          >
            {checkIn.state.groupStep && (
              <div className="surface-work flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-solid-border p-3 mb-3">
                <div aria-live="polite" className="min-w-0 text-sm">
                  <strong className="block">{checkIn.state.groupStep.name || 'Entrada em grupo'}</strong>
                  <span className="text-work-muted">
                    {checkIn.state.groupPrepared} de {checkIn.state.groupStep.total} preenchidas. Nenhuma entrada registrada.
                  </span>
                </div>
                <button type="button" className="btn-secondary" disabled={checkIn.state.endingGroup || checkIn.mutations.launchMutation.isPending}
                  onClick={() => void checkIn.actions.removeVoucher()}>
                  Remover cupom
                </button>
              </div>
            )}
            <CheckInCanvas
              checkIn={checkIn}
              onOpenLockerMap={(rect) => {
                setMapOriginRect(rect);
                setShowMap(true);
              }}
              onOpenFullMenu={(group, rect) => {
                setMenuInitialGroup(group || 'Adicionais');
                setMenuOriginRect(rect);
              }}
            />
          </OperationLayout>

        </div>
      </div>
    </div>
  );
}