import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { resolveEffectiveRole } from '../../utils/rbac';
import { useSystem } from '../sistemas/useSystem';
import { printOperationalReceipt } from '../common/directPrint';
import {
  buildCashMovementReceiptDocument,
  buildShiftCloseReceiptDocument,
  companyLogoForPrint
} from '../common/thermalPrinter';

const CONFIRMATION_DURATION_MS = 5000;
const CLOSING_SHIFT_FLAG = 'vortice_closing_shift';
const MANAGER_ROLES = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'];

function sanitizeNonNegativeDecimal(raw) {
  const normalized = String(raw ?? '').replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  if (parts.length <= 1) return normalized;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

function parseStrictNonNegative(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const normalized = str.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const num = parseFloat(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Number(num.toFixed(2));
}

export function useClose(unitId, onShiftClosed) {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const { state: systemState } = useSystem();
  const isLoggingOutRef = useRef(false);
  const closeDeadlineRef = useRef(0);
  const printedMovementIdsRef = useRef(new Set());

  const effectiveRole = resolveEffectiveRole(user);
  const isManager = MANAGER_ROLES.includes(effectiveRole);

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
  const [approvalFeedback, setApprovalFeedback] = useState('');

  const [confirmationData, setConfirmationData] = useState(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);


  const shift = closeData?.shift || null;
  const company = closeData?.company || null;
  const openCheckInsCount = closeData?.openCheckInsCount || 0;
  const movements = useMemo(() => closeData?.movements || [], [closeData?.movements]);
  const pendingApprovals = useMemo(
    () => closeData?.pendingApprovals || [],
    [closeData?.pendingApprovals]
  );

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

  const pendingSangrias = useMemo(() => {
    return pendingApprovals
      .filter((a) => a.kind === 'WITHDRAWAL')
      .map((a) => ({
        ...a,
        time: new Date(a.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      }));
  }, [pendingApprovals]);

  const pendingNfs = useMemo(() => {
    return pendingApprovals
      .filter((a) => a.kind === 'FISCAL_EXPENSE')
      .map((a) => ({
        ...a,
        fileName: a.fiscalNumber || null,
        time: new Date(a.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      }));
  }, [pendingApprovals]);

  const pendingSangriasCount = useMemo(
    () => pendingSangrias.filter((p) => p.status === 'PENDING').length,
    [pendingSangrias]
  );

  const pendingNfsCount = useMemo(
    () => pendingNfs.filter((p) => p.status === 'PENDING').length,
    [pendingNfs]
  );

  const finishAndReloadShift = useCallback(async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);

    try {
      sessionStorage.removeItem(CLOSING_SHIFT_FLAG);
    } catch {
      // ignora se indisponível
    }

    try {
      if (typeof logout === 'function') {
        await logout();
      } else if (onShiftClosed) {
        onShiftClosed();
      }
    } finally {
      setConfirmationData(null);
      setRemainingMs(0);
      setIsLoggingOut(false);
      isLoggingOutRef.current = false;
    }
  }, [logout, onShiftClosed]);

  useEffect(() => {
    return () => {
      try {
        sessionStorage.removeItem(CLOSING_SHIFT_FLAG);
      } catch {
        // ignora se indisponível
      }
    };
  }, []);

  useEffect(() => {
    if (!confirmationData || isLoggingOut) return;

    const interval = setInterval(() => {
      const left = Math.max(0, closeDeadlineRef.current - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        clearInterval(interval);
        finishAndReloadShift();
      }
    }, 100);

    return () => clearInterval(interval);
  }, [confirmationData, isLoggingOut, finishAndReloadShift]);

  const handleCountChange = (method, value) => {
    setApiError('');
    setCounts((prev) => ({ ...prev, [method]: sanitizeNonNegativeDecimal(value) }));
  };

  const printWithdrawalReceipt = useCallback(
    ({ movementId, typeLabel, amount, reason, fiscalNumber, occurredAt, actorName, receiptCompany, shiftShortCode, isReprint = false }) => {
      const build = (paperWidth) => buildCashMovementReceiptDocument({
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
      void printOperationalReceipt(build, {
        requestKey:!isReprint && movementId ? 'movement:' + movementId : undefined,
        logo:companyLogoForPrint(receiptCompany || company, systemState.settings)
      }).then((result) => { if (!result.ok && !result.cancelled) setApiError(result.message); });
    },
    [company, shift?.shortCode, systemState.settings, user?.name]
  );

  useEffect(() => {
    const handleApprovalResolved = (event) => {
      const detail = event?.detail;
      if (!detail || detail.approvalType !== 'CASH_MOVEMENT_APPROVAL') return;

      queryClient.invalidateQueries({ queryKey: ['close-shift-data', unitId] });

      if (detail.decision === 'APPROVED') {
        setApiError('');
        setApprovalFeedback(
          `Solicitação aprovada por ${detail.decidedByName || 'Gestão'} e lançada no caixa.`
        );
        const mov = detail.movement;
        if (mov?.id && !printedMovementIdsRef.current.has(mov.id)) {
          printedMovementIdsRef.current.add(mov.id);
          const label = mov.kind === 'WITHDRAWAL' ? 'SANGRIA' : 'NF AVULSA';
          printWithdrawalReceipt({
            movementId:mov.id,
            typeLabel: label,
            amount: mov.amount,
            reason: mov.kind === 'FISCAL_EXPENSE' ? mov.reason : '',
            fiscalNumber: mov.fiscalNumber || null,
            occurredAt: mov.occurredAt,
            actorName: mov.actorName,
            receiptCompany: detail.company,
            shiftShortCode: detail.shiftShortCode,
            isReprint: false
          });
        }
      } else if (detail.decision === 'REJECTED') {
        setApprovalFeedback('');
        setApiError(
          `Solicitação recusada por ${detail.decidedByName || 'Gestão'}${detail.decisionNote ? `: ${detail.decisionNote}` : '.'}`
        );
      }
    };

    window.addEventListener('vortice:approval-resolved', handleApprovalResolved);
    return () => window.removeEventListener('vortice:approval-resolved', handleApprovalResolved);
  }, [unitId, queryClient, printWithdrawalReceipt]);

  const printCloseReceipt = useCallback(
    (snapshot, isReprint = false) => {
      const build = (paperWidth) => buildShiftCloseReceiptDocument(snapshot, company, systemState.settings, {
        isReprint,
        paperWidth
      });
      void printOperationalReceipt(build, {
        logo:companyLogoForPrint(snapshot.company || company, systemState.settings),
        closureGrant:snapshot.closePrintGrant,
        legacyBrowser:!snapshot.closePrintGrant,
        requestKey:(isReprint ? 'close-copy:' : 'close:') + snapshot.shiftId
      }).then((result) => { if (!result.ok && !result.cancelled) setApiError(result.message); });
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
    if (!confirmationData || isLoggingOut) return;
    closeDeadlineRef.current = Date.now() + CONFIRMATION_DURATION_MS;
    setRemainingMs(CONFIRMATION_DURATION_MS);
    printCloseReceipt(confirmationData, true);
  }, [confirmationData, isLoggingOut, printCloseReceipt]);

  const addMovementMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/close/movements', payload);
      return response.data;
    },
    onSuccess: (data, variables) => {
      setApiError('');
      queryClient.invalidateQueries({ queryKey: ['close-shift-data', unitId] });

      if (data?.pendingApproval) {
        setApprovalFeedback(
          variables.kind === 'WITHDRAWAL'
            ? 'Solicitação de sangria enviada para Supervisor/Gerente online. Aguardando aprovação.'
            : 'Solicitação de NF avulsa enviada para Supervisor/Gerente online. Aguardando aprovação.'
        );
        return;
      }

      setApprovalFeedback('');
      if (data?.movement?.id) {
        printedMovementIdsRef.current.add(data.movement.id);
      }
      const label = variables.kind === 'WITHDRAWAL' ? 'SANGRIA' : 'NF AVULSA';
      printWithdrawalReceipt({
        movementId:data.movement.id,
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
      setApprovalFeedback('');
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
    const val = parseStrictNonNegative(amount);
    if (!val || val <= 0) {
      setApiError('Informe um valor positivo válido para a sangria.');
      return;
    }
    setApiError('');
    setApprovalFeedback('');
    addMovementMutation.mutate({ kind: 'WITHDRAWAL', amount: val });
  };

  const removeSangria = (id) => {
    setApiError('');
    removeMovementMutation.mutate(id);
  };

  const addNf = (amount, reason, fileName = null) => {
    const val = parseStrictNonNegative(amount);
    if (!val || val <= 0 || !String(reason || '').trim()) {
      setApiError('Informe um valor positivo e o motivo da NF avulsa.');
      return;
    }
    setApiError('');
    setApprovalFeedback('');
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

  const parsedPix = parseStrictNonNegative(counts.pix);
  const parsedCredit = parseStrictNonNegative(counts.credit);
  const parsedDebit = parseStrictNonNegative(counts.debit);
  const parsedCashDrawer = parseStrictNonNegative(counts.cash);

  const hasInvalidCounts =
    parsedPix === null ||
    parsedCredit === null ||
    parsedDebit === null ||
    parsedCashDrawer === null;

  const totalPix = parsedPix ?? 0;
  const totalCredit = parsedCredit ?? 0;
  const totalDebit = parsedDebit ?? 0;
  const totalCashDrawer = parsedCashDrawer ?? 0;

  const totalSangrias = Number(sangrias.reduce((acc, curr) => acc + curr.amount, 0).toFixed(2));
  const totalNfs = Number(nfs.reduce((acc, curr) => acc + curr.amount, 0).toFixed(2));

  const totalCashReported = Number((totalCashDrawer + totalSangrias + totalNfs).toFixed(2));
  const grandTotalReported = Number((totalPix + totalCredit + totalDebit + totalCashReported).toFixed(2));

  const closeMutation = useMutation({
    mutationFn: async () => {
      if (hasInvalidCounts) {
        throw new Error('Os valores declarados no fechamento não podem ser negativos.');
      }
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
      isLoggingOutRef.current = false;
      setIsLoggingOut(false);
      closeDeadlineRef.current = Date.now() + CONFIRMATION_DURATION_MS;
      setShowCloseConfirm(false);
      setRemainingMs(CONFIRMATION_DURATION_MS);
      setConfirmationData(snapshot);
      printCloseReceipt(snapshot, false);
    },
    onError: (err) => {
      try {
        sessionStorage.removeItem(CLOSING_SHIFT_FLAG);
      } catch {
        // ignora se indisponível
      }
      setApiError(err.response?.data?.error || err.message || 'Erro ao encerrar turno.');
      setShowCloseConfirm(false);
    }
  });

  const handleClose = () => {
    if (!shift) return;
    if (hasInvalidCounts) {
      setApiError('Os valores declarados não podem ser negativos.');
      return;
    }
    setApiError('');
    setShowCloseConfirm(true);
  };

  const confirmClose = () => {
    if (closeMutation.isPending) return;
    if (hasInvalidCounts) {
      setApiError('Os valores declarados não podem ser negativos.');
      setShowCloseConfirm(false);
      return;
    }
    closeMutation.mutate();
  };

  return {
    state: {
      isLoading,
      isManager,
      shift,
      company,
      unitSettings: systemState.settings,
      openCheckInsCount,
      counts,
      sangrias,
      nfs,
      pendingSangrias,
      pendingNfs,
      pendingSangriasCount,
      pendingNfsCount,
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
      isLoggingOut,
      showCloseConfirm,
      apiError,
      approvalFeedback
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
      setShowCloseConfirm,
      confirmClose,
      finishAndReloadShift,
      clearApprovalFeedback: () => setApprovalFeedback('')
    },
    mutations: { closeMutation, addMovementMutation, removeMovementMutation }
  };
}
