import { useState, useEffect, useId } from 'react';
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

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (showMap || menuInitialGroup) return;
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [showMap, menuInitialGroup, triggerClose]);

  return (
    <div
      ref={backdropRef}
      className="operation-viewport fixed inset-0 z-50"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <CheckInConfirmation checkIn={checkIn} />

      {showMap && (
        <LockerMapModal
          originRect={mapOriginRect}
          onClose={() => {
            setShowMap(false);
            setMapOriginRect(null);
          }}
          onSelectLocker={(locker) => {
            checkIn.actions.selectSpecificLocker(locker);
          }}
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
            title="Novo Check-in"
            subtitle={checkIn.state.nfcEnabled ? 'Identifique o cliente e vincule a pulseira.' : 'Identifique o cliente e vincule a comanda.'}
            status={checkIn.state.isGuestActive ? 'Em preenchimento' : 'Aguardando cliente'}
            onClose={triggerClose}
          />
          <OperationLayout
            summaryLabel="Comanda"
            total={formatCurrency(checkIn.state.grandTotal)}
            error={checkIn.state.apiError}
            renderSummary={(dock) => <CheckInCommand checkIn={checkIn} actionDock={dock} />}
          >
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