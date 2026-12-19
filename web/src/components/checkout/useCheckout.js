import { useState, useEffect, useCallback, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { resolveEffectiveRole } from '../../utils/rbac';
import { useDragScroll, formatCurrency } from '../checkin/useCheckIn';
import { useSystem } from '../sistemas/useSystem';
import { useNfcReader } from '../../hooks/useNfcReader';

const MANAGER_ROLES = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'];

function getVoidTargetKey(item) {
  if (!item) return '';
  return item.orderItemId || item.id;
}

function makeVoidKey(checkInId, targetKey) {
  return `${checkInId}:${targetKey}`;
}

function validateCPF(cpfRaw) {
  const cpf = cpfRaw.replace(/[^\d]+/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let soma = 0;
  let resto;
  for (let i = 1; i <= 9; i++) soma += parseInt(cpf.substring(i - 1, i), 10) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(cpf.substring(9, 10), 10)) return false;
  soma = 0;
  for (let i = 1; i <= 10; i++) soma += parseInt(cpf.substring(i - 1, i), 10) * (12 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(cpf.substring(10, 11), 10)) return false;
  return true;
}

export function useCheckout(unitId, shiftId) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { state: systemState } = useSystem();

  const effectiveRole = resolveEffectiveRole(user);
  const isManager = MANAGER_ROLES.includes(effectiveRole);

  const [linkedWristbands, setLinkedWristbands] = useState([]);
  const [items, setItems] = useState([]);
  const [searchCode, setSearchCode] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [voucherError, setVoucherError] = useState('');
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);

  const [manualDiscounts, setManualDiscounts] = useState([]);
  const [pendingDiscounts, setPendingDiscounts] = useState([]);
  const [isRequestingDiscount, setIsRequestingDiscount] = useState(false);

  const [approvedVoids, setApprovedVoids] = useState({});
  const [pendingVoids, setPendingVoids] = useState({});
  const [voidDraft, setVoidDraft] = useState(null);
  const [isRequestingVoid, setIsRequestingVoid] = useState(false);

  const [approvalFeedback, setApprovalFeedback] = useState('');
  const [cpf, setCpf] = useState('');
  const [cpfIsValid, setCpfIsValid] = useState(null);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [confirmationData, setConfirmationData] = useState(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [isCardHovered, setIsCardHovered] = useState(false);
  const [apiError, setApiError] = useState('');

  const commandScrollDrag = useDragScroll('y');
  const paymentsDrag = useDragScroll('y');

  const nfcEnabled = systemState.settings?.nfcEnabled ?? true;

  const hydrateExistingApprovals = useCallback(async (linkedIds) => {
    if (isManager || !Array.isArray(linkedIds) || linkedIds.length === 0) return;
    try {
      const res = await api.get('/notifications/approvals/mine');
      const approvals = res.data?.approvals || [];
      const linkedSet = new Set(linkedIds);

      const nextApprovedVoids = {};
      const nextPendingVoids = {};
      const restoredDiscounts = [];
      const restoredPendingDiscounts = [];

      for (const ap of approvals) {
        if (ap.consumedByCheckoutId) continue;

        if (ap.approvalType === 'CHECKOUT_VOID_ITEM') {
          const checkInId = ap.payload?.checkInId;
          const targetKey = ap.payload?.targetKey;
          if (!checkInId || !targetKey || !linkedSet.has(checkInId)) continue;
          const vKey = makeVoidKey(checkInId, targetKey);
          if (ap.approvalStatus === 'APPROVED') {
            nextApprovedVoids[vKey] = {
              approvalId: ap.id,
              approvedByName: ap.decidedByName || 'Gestão'
            };
          } else if (ap.approvalStatus === 'PENDING') {
            nextPendingVoids[vKey] = {
              approvalId: ap.id,
              status: 'PENDING',
              label: ap.payload?.itemLabel || 'Item',
              amount: Number(ap.payload?.amount || 0)
            };
          }
        }

        if (ap.approvalType === 'CHECKOUT_MIXED_DISCOUNT') {
          const apIds = Array.isArray(ap.payload?.checkInIds) ? ap.payload.checkInIds : [];
          if (apIds.length === 0 || !apIds.every((id) => linkedSet.has(id))) continue;
          if (ap.approvalStatus === 'APPROVED') {
            restoredDiscounts.push({
              id: ap.id,
              amount: Number(ap.payload?.amount || 0),
              reason: ap.payload?.reason || '',
              approvalId: ap.id,
              approvedByName: ap.decidedByName || 'Gestão',
              checkInIds: apIds
            });
          } else if (ap.approvalStatus === 'PENDING') {
            restoredPendingDiscounts.push({
              approvalId: ap.id,
              amount: Number(ap.payload?.amount || 0),
              reason: ap.payload?.reason || '',
              checkInIds: apIds
            });
          }
        }
      }

      if (Object.keys(nextApprovedVoids).length > 0) {
        setApprovedVoids((prev) => ({ ...prev, ...nextApprovedVoids }));
      }
      if (Object.keys(nextPendingVoids).length > 0) {
        setPendingVoids((prev) => ({ ...prev, ...nextPendingVoids }));
      }
      if (restoredDiscounts.length > 0) {
        setManualDiscounts((prev) => {
          const existingIds = new Set(prev.map((d) => d.approvalId).filter(Boolean));
          const additions = restoredDiscounts.filter((d) => !existingIds.has(d.approvalId));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }
      if (restoredPendingDiscounts.length > 0) {
        setPendingDiscounts((prev) => {
          const existingIds = new Set(prev.map((d) => d.approvalId));
          const additions = restoredPendingDiscounts.filter((d) => !existingIds.has(d.approvalId));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }
    } catch {
      return;
    }
  }, [isManager]);

  const lookupAndLinkAccount = useCallback(async (rawIdentifier) => {
    const clean = String(rawIdentifier || '').trim();
    if (!clean || linkedWristbands.length >= 4) return;

    setIsLookingUp(true);
    setLookupError('');
    setApiError('');

    try {
      const res = await api.get(`/checkout/account/${encodeURIComponent(clean)}`);
      const account = res.data;

      if (linkedWristbands.some((w) => w.checkInId === account.checkInId)) {
        setLookupError(`Comanda ${account.comandaCode} já está vinculada.`);
        return;
      }

      const hasDepositFee = (account.items || []).some((i) => i.id === 'base-nfc');
      const nextLinkedIds = [...linkedWristbands.map((w) => w.checkInId), account.checkInId];

      setLinkedWristbands((prev) => [
        ...prev,
        {
          id: account.checkInId,
          checkInId: account.checkInId,
          guestName: account.guestName,
          locale: account.locale || 'pt',
          code: account.wristbandCode,
          comandaCode: account.comandaCode,
          lockerNumber: account.lockerNumber,
          wristbandId: account.wristbandId || null,
          hasDepositFee
        }
      ]);

      const mappedItems = (account.items || []).map((item) => ({
        ...item,
        uid: `${account.checkInId}-${item.id}-${Math.random().toString(36).slice(2, 7)}`,
        checkInId: account.checkInId,
        comandaCode: account.comandaCode,
        subtotal: Number((item.price * item.qty).toFixed(2)),
        isCanceled: false,
        wristbandId: account.checkInId
      }));

      setItems((prev) => [...prev, ...mappedItems]);
      setSearchCode('');
      hydrateExistingApprovals(nextLinkedIds);
    } catch (err) {
      setLookupError(err.response?.data?.error || 'Comanda ou pulseira não encontrada.');
    } finally {
      setIsLookingUp(false);
    }
  }, [linkedWristbands, hydrateExistingApprovals]);

  const nfcReader = useNfcReader({
    enabled: nfcEnabled && linkedWristbands.length < 4,
    onRead: lookupAndLinkAccount
  });

  useEffect(() => {
    const handleApprovalResolved = (event) => {
      const detail = event?.detail;
      if (!detail) return;

      if (detail.approvalType === 'CHECKOUT_VOID_ITEM') {
        const checkInId = detail.payload?.checkInId;
        const targetKey = detail.payload?.targetKey;
        if (!checkInId || !targetKey) return;

        const vKey = makeVoidKey(checkInId, targetKey);
        setPendingVoids((prev) => {
          if (!prev[vKey]) return prev;
          const next = { ...prev };
          delete next[vKey];
          return next;
        });

        if (detail.decision === 'APPROVED') {
          setApprovedVoids((prev) => ({
            ...prev,
            [vKey]: {
              approvalId: detail.approvalId,
              approvedByName: detail.decidedByName || 'Gestão'
            }
          }));
          setItems((prev) =>
            prev.map((item) =>
              item.checkInId === checkInId && getVoidTargetKey(item) === targetKey
                ? { ...item, isCanceled: true }
                : item
            )
          );
          setApiError('');
          setApprovalFeedback(
            `Estorno de "${detail.payload?.itemLabel || 'item'}" aprovado por ${detail.decidedByName || 'Gestão'}.`
          );
        } else if (detail.decision === 'REJECTED') {
          setApprovalFeedback('');
          setApiError(
            `Estorno de "${detail.payload?.itemLabel || 'item'}" recusado por ${detail.decidedByName || 'Gestão'}${detail.decisionNote ? `: ${detail.decisionNote}` : '.'}`
          );
        }
        return;
      }

      if (detail.approvalType === 'CHECKOUT_MIXED_DISCOUNT') {
        const approvalId = detail.approvalId;
        const amount = Number(detail.payload?.amount || 0);
        const reason = detail.payload?.reason || '';
        const apIds = Array.isArray(detail.payload?.checkInIds) ? detail.payload.checkInIds : [];

        setPendingDiscounts((prev) => prev.filter((d) => d.approvalId !== approvalId));

        if (detail.decision === 'APPROVED') {
          setManualDiscounts((prev) => {
            if (prev.some((d) => d.approvalId === approvalId)) return prev;
            return [
              ...prev,
              {
                id: approvalId,
                amount,
                reason,
                approvalId,
                approvedByName: detail.decidedByName || 'Gestão',
                checkInIds: apIds
              }
            ];
          });
          setApiError('');
          setApprovalFeedback(
            `Desconto de ${formatCurrency(amount)} aprovado por ${detail.decidedByName || 'Gestão'}.`
          );
        } else if (detail.decision === 'REJECTED') {
          setApprovalFeedback('');
          setApiError(
            `Desconto de ${formatCurrency(amount)} recusado por ${detail.decidedByName || 'Gestão'}${detail.decisionNote ? `: ${detail.decisionNote}` : '.'}`
          );
        }
      }
    };

    window.addEventListener('vortice:approval-resolved', handleApprovalResolved);
    return () => window.removeEventListener('vortice:approval-resolved', handleApprovalResolved);
  }, []);

  useEffect(() => {
    if (!confirmationData || isCardHovered) return;
    const timer = setTimeout(() => {
      if (remainingMs <= 100) {
        setRemainingMs(0);
        setConfirmationData(null);
      } else {
        setRemainingMs((prev) => prev - 100);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [confirmationData, isCardHovered, remainingMs]);

  const handleCpfChange = (raw) => {
    let val = raw.replace(/\D/g, '');
    if (val.length > 11) val = val.slice(0, 11);
    val = val.replace(/(\d{3})(\d)/, '$1.$2');
    val = val.replace(/(\d{3})(\d)/, '$1.$2');
    val = val.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    setCpf(val);
    if (val.length === 14) setCpfIsValid(validateCPF(val));
    else setCpfIsValid(null);
  };

  const handleToggleNfcScan = () => {
    if (!nfcEnabled || linkedWristbands.length >= 4) return;
    if (nfcReader.isScanning) nfcReader.stopScanning();
    else nfcReader.startScanning();
  };

  const handleSearchComanda = () => {
    if (!searchCode.trim() || linkedWristbands.length >= 4) return;
    nfcReader.stopScanning();
    lookupAndLinkAccount(searchCode);
  };

  const handleRemoveWristband = (checkInId) => {
    const remainingWristbands = linkedWristbands.filter((w) => w.checkInId !== checkInId);
    const remainingIds = new Set(remainingWristbands.map((w) => w.checkInId));

    setLinkedWristbands(remainingWristbands);
    setItems((prev) => prev.filter((i) => i.checkInId !== checkInId));
    setVoidDraft((prev) => (prev?.checkInId === checkInId ? null : prev));

    setManualDiscounts((prev) =>
      prev.filter((d) => !d.checkInIds?.length || d.checkInIds.every((id) => remainingIds.has(id)))
    );
    setPendingDiscounts((prev) =>
      prev.filter((d) => !d.checkInIds?.length || d.checkInIds.every((id) => remainingIds.has(id)))
    );

    if (remainingWristbands.length === 0) {
      setPaymentMethods([]);
      setAppliedVoucher(null);
      setVoucherError('');
      setManualDiscounts([]);
      setPendingDiscounts([]);
      setApprovedVoids({});
      setPendingVoids({});
      setApprovalFeedback('');
    }
    setLookupError('');
  };

  const toggleItemRemoval = (uid) => {
    const target = items.find((i) => i.uid === uid);
    if (!target) return;

    if (target.id === 'base-nfc') {
      setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, isCanceled: !item.isCanceled } : item)));
      return;
    }

    if (target.isCanceled) {
      setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, isCanceled: false } : item)));
      return;
    }

    if (isManager || target.subtotal <= 0) {
      setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, isCanceled: true } : item)));
      return;
    }

    const targetKey = getVoidTargetKey(target);
    const vKey = makeVoidKey(target.checkInId, targetKey);

    if (approvedVoids[vKey]) {
      setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, isCanceled: true } : item)));
      return;
    }

    if (pendingVoids[vKey]?.status === 'PENDING') {
      return;
    }

    setApiError('');
    setVoidDraft({
      uid: target.uid,
      checkInId: target.checkInId,
      targetKey,
      label: target.label,
      amount: target.subtotal
    });
  };

  const cancelVoidDraft = () => {
    setVoidDraft(null);
  };

  const confirmVoidDraft = async (reason = '') => {
    if (!voidDraft || isRequestingVoid) return false;
    setIsRequestingVoid(true);
    setApiError('');
    setApprovalFeedback('');

    const { uid, checkInId, targetKey, label, amount } = voidDraft;
    const vKey = makeVoidKey(checkInId, targetKey);

    try {
      const res = await api.post('/notifications/approvals/request', {
        approvalType: 'CHECKOUT_VOID_ITEM',
        checkInId,
        targetKey,
        itemLabel: label,
        amount,
        reason: String(reason || '').trim()
      });

      const approval = res.data?.approval;
      if (res.data?.alreadyApproved) {
        setApprovedVoids((prev) => ({
          ...prev,
          [vKey]: {
            approvalId: approval?.id,
            approvedByName: approval?.decidedByName || 'Gestão'
          }
        }));
        setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, isCanceled: true } : item)));
        setApprovalFeedback(`Estorno de "${label}" já aprovado por ${approval?.decidedByName || 'Gestão'}.`);
      } else {
        setPendingVoids((prev) => ({
          ...prev,
          [vKey]: {
            approvalId: approval?.id,
            status: 'PENDING',
            label,
            amount
          }
        }));
        setApprovalFeedback(
          `Solicitação de estorno de "${label}" enviada para Supervisor/Gerente online.`
        );
      }

      setVoidDraft(null);
      return true;
    } catch (err) {
      setApiError(err.response?.data?.error || 'Erro ao solicitar aprovação de estorno.');
      return false;
    } finally {
      setIsRequestingVoid(false);
    }
  };

  const toggleWristbandReturned = (checkInId) => {
    setItems((prev) =>
      prev.map((item) =>
        item.checkInId === checkInId && item.id === 'base-nfc'
          ? { ...item, isCanceled: !item.isCanceled }
          : item
      )
    );
  };

  const resetState = () => {
    nfcReader.stopScanning();
    setLinkedWristbands([]);
    setItems([]);
    setAppliedVoucher(null);
    setVoucherError('');
    setManualDiscounts([]);
    setPendingDiscounts([]);
    setApprovedVoids({});
    setPendingVoids({});
    setVoidDraft(null);
    setApprovalFeedback('');
    setCpf('');
    setCpfIsValid(null);
    setPaymentMethods([]);
    setSearchCode('');
    setLookupError('');
    setApiError('');
  };

  const displayedPaymentMethods = useMemo(() => {
    if (paymentMethods.length <= 6) {
      return paymentMethods.map((p) => ({ ...p, isGrouped: false, ids: [p.id], count: 1 }));
    }
    const grouped = {};
    paymentMethods.forEach((p) => {
      if (!grouped[p.method]) {
        grouped[p.method] = { id: p.method, method: p.method, amount: 0, ids: [], isGrouped: true, count: 0 };
      }
      grouped[p.method].amount += p.amount;
      grouped[p.method].ids.push(p.id);
      grouped[p.method].count += 1;
    });
    return Object.values(grouped);
  }, [paymentMethods]);

  const handleRemovePayment = (idOrIds) => {
    if (Array.isArray(idOrIds)) {
      setPaymentMethods((prev) => prev.filter((p) => !idOrIds.includes(p.id)));
    } else {
      setPaymentMethods((prev) => prev.filter((p) => p.id !== idOrIds));
    }
  };

  const handleRemoveManualDiscount = (id) => {
    setManualDiscounts((prev) => prev.filter((d) => d.id !== id));
  };

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      if (a.id === 'base-nfc' && b.id !== 'base-nfc') return -1;
      if (a.id !== 'base-nfc' && b.id === 'base-nfc') return 1;
      return 0;
    });
  }, [items]);

  const hasNfcDepositItems = useMemo(
    () => sortedItems.some((i) => i.id === 'base-nfc'),
    [sortedItems]
  );

  const wristbandReturnStatus = useMemo(() => {
    const status = {};
    for (const item of items) {
      if (item.id === 'base-nfc') {
        status[item.checkInId] = Boolean(item.isCanceled);
      }
    }
    return status;
  }, [items]);

  const activeItems = useMemo(() => sortedItems.filter((i) => !i.isCanceled), [sortedItems]);

  const activeSubtotal = useMemo(() => {
    return Number(activeItems.reduce((acc, item) => acc + item.subtotal, 0).toFixed(2));
  }, [activeItems]);

  const entryItemsTotal = useMemo(() => {
    return activeItems
      .filter((i) => i.id === 'base-entry' || i.id === 'base-entry-extra')
      .reduce((sum, i) => sum + i.subtotal, 0);
  }, [activeItems]);

  const consumptionItemsTotal = useMemo(() => {
    return activeItems
      .filter((i) => i.itemType === 'consumption')
      .reduce((sum, i) => sum + i.subtotal, 0);
  }, [activeItems]);

  const applyVoucher = useCallback(async (rawCode) => {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return false;

    setIsValidatingVoucher(true);
    setVoucherError('');

    try {
      const res = await api.post('/vouchers/validate', {
        code: clean,
        entryPrice: entryItemsTotal,
        lockerPrice: 0,
        consumptionSubtotal: consumptionItemsTotal
      });

      setAppliedVoucher({
        code: res.data.voucher.code,
        voucher: res.data.voucher,
        effect: res.data.effect
      });
      return true;
    } catch (err) {
      setAppliedVoucher(null);
      setVoucherError(err.response?.data?.error || 'Voucher inválido ou expirado.');
      return false;
    } finally {
      setIsValidatingVoucher(false);
    }
  }, [entryItemsTotal, consumptionItemsTotal]);

  const removeVoucher = () => {
    setAppliedVoucher(null);
    setVoucherError('');
  };

  const voucherDiscountAmt = useMemo(() => {
    if (!appliedVoucher?.voucher) return 0;
    const v = appliedVoucher.voucher;
    const val = Number(v.value || 0);
    let base = entryItemsTotal;
    if (v.appliesTo === 'CONSUMPTION') base = consumptionItemsTotal;
    else if (v.appliesTo === 'TOTAL') base = entryItemsTotal + consumptionItemsTotal;

    if (v.benefitType === 'vip') return base;
    if (v.benefitType === 'percent') return Number(((base * Math.min(100, Math.max(0, val))) / 100).toFixed(2));
    if (v.benefitType === 'fixed') return Math.min(base, Math.max(0, val));
    if (v.benefitType === 'fixed_price') return Math.max(0, base - val);
    return 0;
  }, [appliedVoucher, entryItemsTotal, consumptionItemsTotal]);

  const manualDiscountAmt = useMemo(() => {
    const raw = manualDiscounts.reduce((sum, d) => sum + Number(d.amount || 0), 0);
    const cap = Math.max(0, activeSubtotal - voucherDiscountAmt);
    return Number(Math.min(cap, raw).toFixed(2));
  }, [manualDiscounts, activeSubtotal, voucherDiscountAmt]);

  const discountAmt = useMemo(() => {
    return Number(Math.min(activeSubtotal, voucherDiscountAmt + manualDiscountAmt).toFixed(2));
  }, [activeSubtotal, voucherDiscountAmt, manualDiscountAmt]);

  const discountLabel = useMemo(() => {
    if (appliedVoucher && manualDiscountAmt > 0) {
      return `Voucher (${appliedVoucher.code}) + Desconto`;
    }
    if (appliedVoucher) return `Voucher (${appliedVoucher.code})`;
    return 'Desconto';
  }, [appliedVoucher, manualDiscountAmt]);

  const grandTotal = useMemo(() => {
    return Number(Math.max(0, activeSubtotal - discountAmt).toFixed(2));
  }, [activeSubtotal, discountAmt]);

  const totalPaid = useMemo(() => {
    return Number(paymentMethods.reduce((acc, p) => acc + p.amount, 0).toFixed(2));
  }, [paymentMethods]);

  const remaining = Number(Math.max(0, grandTotal - totalPaid).toFixed(2));
  const change = Number(Math.max(0, totalPaid - grandTotal).toFixed(2));
  const isFullyPaid = linkedWristbands.length > 0 && totalPaid + 0.001 >= grandTotal;

  const requestOrApplyManualDiscount = async (rawAmount, reason = '') => {
    const amount = Number(parseFloat(rawAmount).toFixed(2));
    if (!Number.isFinite(amount) || amount <= 0) {
      setApiError('Informe um valor de desconto válido maior que zero.');
      return { ok: false };
    }
    if (amount > remaining + 0.001) {
      setApiError(`O desconto não pode exceder o saldo restante (${formatCurrency(remaining)}).`);
      return { ok: false };
    }

    const cleanReason = String(reason || '').trim().slice(0, 240);
    const checkInIds = linkedWristbands.map((w) => w.checkInId);
    setApiError('');
    setApprovalFeedback('');

    if (isManager) {
      setManualDiscounts((prev) => [
        ...prev,
        {
          id: `mgr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          amount,
          reason: cleanReason,
          approvalId: null,
          approvedByName: user?.name || 'Gestão',
          checkInIds
        }
      ]);
      return { ok: true, applied: true };
    }

    setIsRequestingDiscount(true);
    try {
      const res = await api.post('/notifications/approvals/request', {
        approvalType: 'CHECKOUT_MIXED_DISCOUNT',
        checkInIds,
        amount,
        reason: cleanReason
      });
      const approval = res.data?.approval;
      setPendingDiscounts((prev) => [
        ...prev,
        {
          approvalId: approval?.id || `pending-${Date.now()}`,
          amount,
          reason: cleanReason,
          checkInIds
        }
      ]);
      setApprovalFeedback(
        `Solicitação de desconto (${formatCurrency(amount)}) enviada para Supervisor/Gerente online.`
      );
      return { ok: true, pending: true };
    } catch (err) {
      setApiError(err.response?.data?.error || 'Erro ao solicitar aprovação de desconto.');
      return { ok: false };
    } finally {
      setIsRequestingDiscount(false);
    }
  };

  const guestDisplayTitle = linkedWristbands.length > 1
    ? `${linkedWristbands.length} comandas vinculadas`
    : (linkedWristbands[0]?.guestName || '');

  const comandaSubtitle = linkedWristbands.length > 1
    ? linkedWristbands.map((w) => `${w.guestName.split(' ')[0]} - ${w.comandaCode}`).join('  •  ')
    : '';

  const displayItemsRaw = sortedItems.map((item) => {
    if (item.isCanceled) {
      return {
        ...item,
        isDeposit: false,
        isFree: false,
        subtotal: 0,
        note: item.id === 'base-nfc' ? 'Pulseira devolvida' : 'Removido',
        noteKind: item.id === 'base-nfc' ? 'wristband_returned' : 'removed'
      };
    }
    return item;
  });

  const checkoutLocale = linkedWristbands[0]?.locale || 'pt';

  const syncPayload = JSON.stringify({
    mode: 'checkout',
    locale: checkoutLocale,
    guestName: guestDisplayTitle,
    linkedCount: linkedWristbands.length,
    nfcLinked: linkedWristbands.length > 0,
    comandaCode: linkedWristbands.length === 1 ? (linkedWristbands[0]?.comandaCode || '') : '',
    comandaSubtitle,
    items: displayItemsRaw,
    discountAmt,
    discountLabel,
    voucherCodeOrName: appliedVoucher ? (appliedVoucher.code || appliedVoucher.name || '') : '',
    grandTotal,
    totalPaid,
    remaining,
    change,
    payments: displayedPaymentMethods
  });

  useEffect(() => {
    const channel = new BroadcastChannel('vortice_cfd_sync');
    channel.postMessage({ type: 'SYNC', payload: JSON.parse(syncPayload) });
    return () => channel.close();
  }, [syncPayload]);

  useEffect(() => {
    const channel = new BroadcastChannel('vortice_cfd_sync');
    return () => {
      channel.postMessage({ type: 'CLEAR' });
      channel.close();
    };
  }, []);

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      const usedVoidApprovalIds = [];

      const accountsPayload = linkedWristbands.map((wb) => {
        const wbItems = sortedItems.filter((i) => i.checkInId === wb.checkInId);
        const nfcItem = wbItems.find((i) => i.id === 'base-nfc');
        const entryItem = wbItems.find((i) => i.id === 'base-entry');
        const extraItem = wbItems.find((i) => i.id === 'base-entry-extra');
        const voidedOrderItemIds = wbItems
          .filter((i) => i.orderItemId && i.isCanceled)
          .map((i) => i.orderItemId);

        if (entryItem?.isCanceled) {
          const ap = approvedVoids[makeVoidKey(wb.checkInId, 'base-entry')];
          if (ap?.approvalId) usedVoidApprovalIds.push(ap.approvalId);
        }
        if (extraItem?.isCanceled) {
          const ap = approvedVoids[makeVoidKey(wb.checkInId, 'base-entry-extra')];
          if (ap?.approvalId) usedVoidApprovalIds.push(ap.approvalId);
        }
        for (const oiId of voidedOrderItemIds) {
          const ap = approvedVoids[makeVoidKey(wb.checkInId, oiId)];
          if (ap?.approvalId) usedVoidApprovalIds.push(ap.approvalId);
        }

        return {
          checkInId: wb.checkInId,
          wristbandReturned: nfcItem ? Boolean(nfcItem.isCanceled) : true,
          cancelEntry: Boolean(entryItem?.isCanceled),
          cancelExtraDays: Boolean(extraItem?.isCanceled),
          voidedOrderItemIds
        };
      });

      const res = await api.post('/checkout', {
        shiftId: shiftId || null,
        accounts: accountsPayload,
        payments: paymentMethods.map((p) => ({ method: p.method, amount: p.amount })),
        invoiceCpf: cpfIsValid ? cpf : null,
        voucherCode: appliedVoucher?.code || null,
        voidApprovalIds: [...new Set(usedVoidApprovalIds)],
        manualDiscounts: manualDiscounts.map((d) => ({
          amount: d.amount,
          reason: d.reason || null,
          approvalId: d.approvalId || null
        }))
      });

      return {
        checkoutId: res.data.checkoutId,
        unitId,
        guestName: guestDisplayTitle,
        linkedWristbands,
        cpf: cpfIsValid ? cpf : '',
        items: sortedItems,
        discountAmt: res.data.discount ?? discountAmt,
        grandTotal: res.data.total,
        paymentMethods: displayedPaymentMethods,
        totalPaid: res.data.totalPaid,
        change: res.data.change,
        company: res.data.company,
        timestamp: res.data.timestamp
      };
    },
    onSuccess: (snapshot) => {
      queryClient.invalidateQueries({ queryKey: ['active-checkins', unitId] });
      queryClient.invalidateQueries({ queryKey: ['current-shift'] });
      queryClient.invalidateQueries({ queryKey: ['lockers'] });
      queryClient.invalidateQueries({ queryKey: ['eligible-returns', unitId] });
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['my-approvals'] });

      resetState();
      setIsCardHovered(false);
      setRemainingMs(10000);
      setConfirmationData(snapshot);
    },
    onError: (err) => {
      setApiError(err.response?.data?.error || err.message || 'Erro ao finalizar checkout.');
    }
  });

  const handleCheckout = () => {
    if (!isFullyPaid || checkoutMutation.isPending) return;
    setApiError('');
    checkoutMutation.mutate();
  };

  return {
    state: {
      isManager,
      linkedWristbands,
      items: sortedItems,
      hasNfcDepositItems,
      wristbandReturnStatus,
      searchCode,
      isLookingUp,
      lookupError,
      nfcEnabled,
      nfcReader,
      appliedVoucher,
      voucherError,
      isValidatingVoucher,
      voucherDiscountAmt,
      manualDiscounts,
      manualDiscountAmt,
      pendingDiscounts,
      isRequestingDiscount,
      approvedVoids,
      pendingVoids,
      voidDraft,
      isRequestingVoid,
      approvalFeedback,
      discountAmt,
      discountLabel,
      cpf,
      cpfIsValid,
      paymentMethods,
      displayedPaymentMethods,
      confirmationData,
      remainingMs,
      isCardHovered,
      grandTotal,
      totalPaid,
      remaining,
      change,
      isFullyPaid,
      apiError,
      unitSettings: systemState.settings
    },
    actions: {
      handleToggleNfcScan,
      handleSearchComanda,
      setSearchCode,
      handleRemoveWristband,
      toggleItemRemoval,
      cancelVoidDraft,
      confirmVoidDraft,
      toggleWristbandReturned,
      applyVoucher,
      removeVoucher,
      requestOrApplyManualDiscount,
      handleRemoveManualDiscount,
      clearApprovalFeedback: () => setApprovalFeedback(''),
      handleCpfChange,
      setPaymentMethods,
      handleRemovePayment,
      handleCheckout,
      setConfirmationData,
      setRemainingMs,
      setIsCardHovered
    },
    drags: { commandScrollDrag, paymentsDrag },
    mutations: { checkoutMutation }
  };
}
