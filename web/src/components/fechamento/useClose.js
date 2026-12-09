import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useDragScroll } from '../checkin/useCheckIn';
import { useSystem } from '../sistemas/useSystem';
import {
  getSavedThermalPaperWidth,
  buildCashMovementReceiptText,
  buildShiftCloseReceiptText,
  printThermalDocument
} from '../common/thermalPrinter';

const CONFIRMATION_DURATION_MS = 5000;
const CLOSING_SHIFT_FLAG = 'vortice_closing_shift';

export function useClose(unitId, onShiftClosed) {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const { state: systemState } = useSystem();
  const isLoggingOutRef = useRef(false);

  const { data: closeData, isLoading } = useQuery({
    queryKey: ['close-shift-data', unitId],
    queryFn: async () => {
      const response = await api.get('/close/current');
      return response.data;
    },
    staleTime: 1000 * 15
  });

  const [counts, setCounts] = useState({ pix: '', credit: '', debit: '', cash: '' });
  const [observations, setObservations] = useState('');
  const [apiError, setApiError] = useState('');

  const [confirmationData, setConfirmationData] = useState(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [isCardHovered, setIsCardHovered] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const canvasScrollDrag = useDragScroll('y');
  const commandScrollDrag = useDragScroll('y');

  const shift = closeData?.shift || null;
  const company = closeData?.company || null;
  const openCheckInsCount = closeData?.openCheckInsCount || 0;
  const movements = closeData?.movements || [];

  const sangrias = useMemo(() => {
    return movements
      .filter((m) => m.kind === 'WITHDRAWAL')
      .map((m) => ({
        id: m.id,
        amount: m.amount,
        reason: m.reason,
        actorName: m.actorName || '',
        occurredAt: m.occurredAt,
        time: new Date(m.occurredAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      }));
  }, [movements]);

  const nfs = useMemo(() => {
    return movements
      .filter((m) => m.kind === 'FISCAL_EXPENSE')
      .map((m) => ({
        id: m.id,
        amount: m.amount,
        reason: m.reason,
        fileName: m.fiscalNumber || null,
        actorName: m.actorName || '',
        occurredAt: m.occurredAt,
        time: new Date(m.occurredAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      }));
  }, [movements]);

  const finishAndReloadShift = useCallback(async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    try {
      sessionStorage.removeItem(CLOSING_SHIFT_FLAG);
    } catch {
      // ignora se indisponível
    }
    setConfirmationData(null);
    setRemainingMs(0);
    setIsCardHovered(false);
    queryClient.clear();
    if (typeof logout === 'function') {
      await logout();
    } else if (onShiftClosed) {
      onShiftClosed();
    }
  }, [queryClient, logout, onShiftClosed]);

  useEffect(() => {
    if (!confirmationData || isCardHovered) return;
    const timer = setTimeout(() => {
      if (remainingMs <= 100) {
        finishAndReloadShift();
      } else {
        setRemainingMs((prev) => prev - 100);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [confirmationData, isCardHovered, remainingMs, finishAndReloadShift]);

  const handleCountChange = (method, value) => {
    setCounts((prev) => ({ ...prev, [method]: value }));
  };

  const printWithdrawalReceipt = useCallback(
    ({ typeLabel, amount, reason, fiscalNumber, occurredAt, actorName, receiptCompany, shiftShortCode, isReprint = false }) => {
      const paperWidth = getSavedThermalPaperWidth();
      const text = buildCashMovementReceiptText({
        typeLabel,
        amount,
        reason,
        fiscalNumber,
        occurredAt,
        actorName: actorName || user?.name || '',
        shiftShortCode: shiftShortCode || shift?.shortCode || '-',
        company: receiptCompany || company,
        fallbackSettings: systemState.settings,
        isReprint,
        paperWidth
      });
      printThermalDocument(text, paperWidth);
    },
    [company, shift?.shortCode, systemState.settings, user?.name]
  );

  const printCloseReceipt = useCallback(
    (snapshot, isReprint = false) => {
      const paperWidth = getSavedThermalPaperWidth();
      const text = buildShiftCloseReceiptText(snapshot, company, systemState.settings, {
        isReprint,
        paperWidth
      });
      printThermalDocument(text, paperWidth);
    },
    [company, systemState.settings]
  );

  const reprintSangria = useCallback(
    (sangria) => {
      if (!sangria) return;
      printWithdrawalReceipt({
        typeLabel: 'SANGRIA',
        amount: sangria.amount,
        reason: '',
        occurredAt: sangria.occurredAt,
        actorName: sangria.actorName,
        isReprint: true
      });
    },
    [printWithdrawalReceipt]
  );

  const reprintNf = useCallback(
    (nf) => {
      if (!nf) return;
      printWithdrawalReceipt({
        typeLabel: 'NF AVULSA',
        amount: nf.amount,
        reason: nf.reason,
        fiscalNumber: nf.fileName,
        occurredAt: nf.occurredAt,
        actorName: nf.actorName,
        isReprint: true
      });
    },
    [printWithdrawalReceipt]
  );

  const reprintCloseReceipt = useCallback(() => {
    if (!confirmationData) return;
    printCloseReceipt(confirmationData, true);
  }, [confirmationData, printCloseReceipt]);

  const addMovementMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/close/movements', payload);
      return response.data;
    },
    onSuccess: (data, variables) => {
      setApiError('');
      queryClient.invalidateQueries({ queryKey: ['close-shift-data', unitId] });
      const label = variables.kind === 'WITHDRAWAL' ? 'SANGRIA' : 'NF AVULSA';
      printWithdrawalReceipt({
        typeLabel: label,
        amount: data.movement.amount,
        reason: variables.kind === 'FISCAL_EXPENSE' ? data.movement.reason : '',
        fiscalNumber: data.movement.fiscalNumber || null,
        occurredAt: data.movement.occurredAt,
        actorName: data.movement.actorName,
        receiptCompany: data.company,
        shiftShortCode: data.shiftShortCode,
        isReprint: false
      });
    },
    onError: (err) => {
      setApiError(err.response?.data?.error || 'Erro ao lançar movimentação.');
    }
  });

  const removeMovementMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/close/movements/${id}`);
    },
    onSuccess: () => {
      setApiError('');
      queryClient.invalidateQueries({ queryKey: ['close-shift-data', unitId] });
    },
    onError: (err) => {
      setApiError(err.response?.data?.error || 'Erro ao remover movimentação.');
    }
  });

  const addSangria = (amount) => {
    const val = parseFloat(String(amount).replace(',', '.'));
    if (!val || Number.isNaN(val) || val <= 0) return;
    setApiError('');
    addMovementMutation.mutate({ kind: 'WITHDRAWAL', amount: val });
  };

  const removeSangria = (id) => {
    setApiError('');
    removeMovementMutation.mutate(id);
  };

  const addNf = (amount, reason, fileName = null) => {
    const val = parseFloat(String(amount).replace(',', '.'));
    if (!val || Number.isNaN(val) || val <= 0 || !String(reason || '').trim()) return;
    setApiError('');
    addMovementMutation.mutate({
      kind: 'FISCAL_EXPENSE',
      amount: val,
      reason: String(reason).trim(),
      fiscalNumber: fileName || null
    });
  };

  const removeNf = (id) => {
    setApiError('');
    removeMovementMutation.mutate(id);
  };

  const safeParse = (val) => parseFloat(String(val).replace(',', '.')) || 0;

  const totalPix = safeParse(counts.pix);
  const totalCredit = safeParse(counts.credit);
  const totalDebit = safeParse(counts.debit);
  const totalCashDrawer = safeParse(counts.cash);

  const totalSangrias = Number(sangrias.reduce((acc, curr) => acc + curr.amount, 0).toFixed(2));
  const totalNfs = Number(nfs.reduce((acc, curr) => acc + curr.amount, 0).toFixed(2));

  const totalCashReported = Number((totalCashDrawer + totalSangrias + totalNfs).toFixed(2));
  const grandTotalReported = Number((totalPix + totalCredit + totalDebit + totalCashReported).toFixed(2));

  const closeMutation = useMutation({
    mutationFn: async () => {
      try {
        sessionStorage.setItem(CLOSING_SHIFT_FLAG, '1');
      } catch {
        // ignora se indisponível
      }
      const response = await api.post('/close/finalize', {
        counts: {
          pix: totalPix,
          credit: totalCredit,
          debit: totalDebit,
          cash: totalCashDrawer
        },
        observations
      });
      return response.data;
    },
    onSuccess: (snapshot) => {
      setApiError('');
      printCloseReceipt(snapshot, false);
      setShowCloseConfirm(false);
      setIsCardHovered(false);
      setRemainingMs(CONFIRMATION_DURATION_MS);
      setConfirmationData(snapshot);
    },
    onError: (err) => {
      try {
        sessionStorage.removeItem(CLOSING_SHIFT_FLAG);
      } catch {
        // ignora se indisponível
      }
      setApiError(err.response?.data?.error || 'Erro ao encerrar turno.');
      setShowCloseConfirm(false);
    }
  });

  const handleClose = () => {
    if (!shift) return;
    setApiError('');
    setShowCloseConfirm(true);
  };

  const confirmClose = () => {
    if (closeMutation.isPending) return;
    closeMutation.mutate();
  };

  return {
    state: {
      isLoading,
      shift,
      company,
      unitSettings: systemState.settings,
      openCheckInsCount,
      counts,
      sangrias,
      nfs,
      observations,
      totalPix,
      totalCredit,
      totalDebit,
      totalCashDrawer,
      totalSangrias,
      totalNfs,
      totalCashReported,
      grandTotalReported,
      confirmationData,
      remainingMs,
      isCardHovered,
      showCloseConfirm,
      apiError
    },
    actions: {
      handleCountChange,
      addSangria,
      removeSangria,
      reprintSangria,
      addNf,
      removeNf,
      reprintNf,
      reprintCloseReceipt,
      setObservations,
      handleClose,
      setConfirmationData,
      setRemainingMs,
      setIsCardHovered,
      setShowCloseConfirm,
      confirmClose,
      finishAndReloadShift
    },
    drags: { canvasScrollDrag, commandScrollDrag },
    mutations: { closeMutation, addMovementMutation, removeMovementMutation }
  };
}