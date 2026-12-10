import { useState, useEffect, useCallback, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useDragScroll } from '../checkin/useCheckIn';
import { useSystem } from '../sistemas/useSystem';
import { useNfcReader } from '../../hooks/useNfcReader';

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
  const queryClient = useQueryClient();
  const { state: systemState } = useSystem();

  const [linkedWristbands, setLinkedWristbands] = useState([]);
  const [items, setItems] = useState([]);
  const [searchCode, setSearchCode] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [voucherError, setVoucherError] = useState('');
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);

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

      setLinkedWristbands((prev) => [
        ...prev,
        {
          id: account.checkInId,
          checkInId: account.checkInId,
          guestName: account.guestName,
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
    } catch (err) {
      setLookupError(err.response?.data?.error || 'Comanda ou pulseira não encontrada.');
    } finally {
      setIsLookingUp(false);
    }
  }, [linkedWristbands]);

  const nfcReader = useNfcReader({
    enabled: nfcEnabled && linkedWristbands.length < 4,
    onRead: lookupAndLinkAccount
  });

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
    const remainingCount = linkedWristbands.filter((w) => w.checkInId !== checkInId).length;
    setLinkedWristbands((prev) => prev.filter((w) => w.checkInId !== checkInId));
    setItems((prev) => prev.filter((i) => i.checkInId !== checkInId));
    if (remainingCount === 0) {
      setPaymentMethods([]);
      setAppliedVoucher(null);
      setVoucherError('');
    }
    setLookupError('');
  };

  const toggleItemRemoval = (uid) => {
    setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, isCanceled: !item.isCanceled } : item)));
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

  const discountAmt = useMemo(() => {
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

  const discountLabel = appliedVoucher ? `Voucher (${appliedVoucher.code})` : 'Desconto';

  const grandTotal = useMemo(() => {
    const sum = activeItems.reduce((acc, item) => acc + item.subtotal, 0);
    return Number(Math.max(0, sum - discountAmt).toFixed(2));
  }, [activeItems, discountAmt]);

  const totalPaid = useMemo(() => {
    return Number(paymentMethods.reduce((acc, p) => acc + p.amount, 0).toFixed(2));
  }, [paymentMethods]);

  const remaining = Number(Math.max(0, grandTotal - totalPaid).toFixed(2));
  const change = Number(Math.max(0, totalPaid - grandTotal).toFixed(2));
  const isFullyPaid = linkedWristbands.length > 0 && totalPaid + 0.001 >= grandTotal;

  const guestDisplayTitle = linkedWristbands.length > 1
    ? `${linkedWristbands.length} comandas vinculadas`
    : (linkedWristbands[0]?.guestName || '');

  const comandaSubtitle = linkedWristbands.length > 1
    ? linkedWristbands.map((w) => `${w.guestName.split(' ')[0]} - ${w.comandaCode}`).join('  •  ')
    : (linkedWristbands[0]?.comandaCode ? `Cód: ${linkedWristbands[0].comandaCode}` : '');

  const displayItemsRaw = sortedItems.map((item) => {
    if (item.isCanceled) {
      return {
        ...item,
        isDeposit: false,
        isFree: false,
        subtotal: 0,
        note: item.id === 'base-nfc' ? 'Pulseira devolvida' : 'Removido'
      };
    }
    return item;
  });

  const syncPayload = JSON.stringify({
    mode: 'checkout',
    guestName: guestDisplayTitle,
    nfcLinked: linkedWristbands.length > 0,
    comandaSubtitle,
    items: displayItemsRaw,
    discountAmt,
    discountLabel,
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
      const accountsPayload = linkedWristbands.map((wb) => {
        const wbItems = sortedItems.filter((i) => i.checkInId === wb.checkInId);
        const nfcItem = wbItems.find((i) => i.id === 'base-nfc');
        const entryItem = wbItems.find((i) => i.id === 'base-entry');
        const extraItem = wbItems.find((i) => i.id === 'base-entry-extra');
        const voidedOrderItemIds = wbItems
          .filter((i) => i.orderItemId && i.isCanceled)
          .map((i) => i.orderItemId);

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
        voucherCode: appliedVoucher?.code || null
      });

      return {
        checkoutId: res.data.checkoutId,
        unitId,
        guestName: guestDisplayTitle,
        linkedWristbands,
        cpf: cpfIsValid ? cpf : '',
        items: sortedItems,
        discountAmt,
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
      toggleWristbandReturned,
      applyVoucher,
      removeVoucher,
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