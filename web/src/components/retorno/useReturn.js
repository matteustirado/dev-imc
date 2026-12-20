import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useDragScroll } from '../checkin/useCheckIn';
import { useLockers } from '../armarios/useLockers';
import { useLockerHold } from '../armarios/useLockerHold';
import { useMenu } from '../cardapio/useMenu';
import { useSystem } from '../sistemas/useSystem';
import { useNfcReader } from '../../hooks/useNfcReader';
import { normalizeClientLocale } from '../../utils/clientDisplayI18n';

const CONFIRMATION_DURATION_MS = 10000;
const DEFAULT_RETURN_LIMIT_MINUTES = 1440;

export function formatReturnLimitLabel(rawMinutes) {
  const mins = Number(rawMinutes);
  if (!Number.isFinite(mins) || mins <= 0) return '24h';
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (rem === 0) return `${hours}h (${mins} min)`;
  return `${hours}h ${rem}min`;
}

export function formatReturnDeadline(isoDate) {
  if (!isoDate) return 'Sem prazo';
  const target = new Date(isoDate);
  const now = new Date();
  const timeStr = target.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const todayKey = now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  if (target.toDateString() === todayKey) return `Hoje, ${timeStr}`;
  if (target.toDateString() === tomorrow.toDateString()) return `Amanhã, ${timeStr}`;
  return `${target.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${timeStr}`;
}

export function useReturn(unitId, shiftId) {
  const queryClient = useQueryClient();

  const { state: systemState } = useSystem();
  const { state: lockerState } = useLockers();
  const { state: menuState } = useMenu();

  const { data: eligibleData, isLoading: isLoadingReturns } = useQuery({
    queryKey: ['eligible-returns', unitId],
    queryFn: async () => {
      const response = await api.get('/returns/eligible');
      return response.data;
    },
    staleTime: 1000 * 15
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedComanda, setSelectedComanda] = useState(null);

  const [nfcLinked, setNfcLinked] = useState(false);
  const [nfcData, setNfcData] = useState(null);
  const [isValidatingNfc, setIsValidatingNfc] = useState(false);
  const [nfcError, setNfcError] = useState('');

  const [selectedTierId, setSelectedTierId] = useState(null);
  const [selectedLocker, setSelectedLocker] = useState(null);

  const [expandedSection, setExpandedSection] = useState('lockers');
  const [additionalSearch, setAdditionalSearch] = useState('');
  const [showAdditionalSearch, setShowAdditionalSearch] = useState(false);
  const [additionalQuantities, setAdditionalQuantities] = useState({});

  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [voucherError, setVoucherError] = useState('');
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);

  const [confirmationData, setConfirmationData] = useState(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [isCardHovered, setIsCardHovered] = useState(false);
  const [apiError, setApiError] = useState(null);

  const comandaScrollDrag = useDragScroll('y');
  const additionalsDrag = useDragScroll('x');

  const returnsEnabled = eligibleData?.returnsEnabled ?? (systemState.settings?.returnsEnabled ?? true);
  const rawLimit = Number(eligibleData?.returnTimeLimit ?? systemState.settings?.returnTimeLimit);
  const returnTimeLimit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : DEFAULT_RETURN_LIMIT_MINUTES;
  const returnTimeLabel = formatReturnLimitLabel(returnTimeLimit);
  const nfcEnabled = eligibleData?.nfcEnabled ?? (systemState.settings?.nfcEnabled ?? true);

  const verifyAndLinkWristband = useCallback(async (rawHash) => {
    const clean = String(rawHash || '').trim().toUpperCase();
    if (!clean) return;

    setIsValidatingNfc(true);
    setNfcError('');

    try {
      await api.get(`/checkin/wristband/${encodeURIComponent(clean)}`);
      setNfcData(clean);
      setNfcLinked(true);
    } catch (err) {
      setNfcLinked(false);
      setNfcData(null);
      setNfcError(err.response?.data?.error || 'Pulseira inválida ou já em uso.');
    } finally {
      setIsValidatingNfc(false);
    }
  }, []);

  const nfcReader = useNfcReader({
    enabled: nfcEnabled && Boolean(selectedComanda),
    onRead: verifyAndLinkWristband
  });
  const nfcReaderRef = useRef(nfcReader);
  nfcReaderRef.current = nfcReader;

  useEffect(() => {
    if (!nfcEnabled) {
      nfcReaderRef.current.stopScanning();
      setNfcLinked(false);
      setNfcData(null);
      setNfcError('');
    }
  }, [nfcEnabled]);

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

  const { hold, pending: holdPending, reserve, release } = useLockerHold(shiftId, () => {
    setSelectedLocker(null);
    setSelectedTierId(null);
    setApiError('A reserva do armário expirou. Selecione novamente.');
  });

  const eligibleReturns = useMemo(() => eligibleData?.items || [], [eligibleData?.items]);

  const filteredReturns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return eligibleReturns;
    return eligibleReturns.filter(
      (c) =>
        c.guestName.toLowerCase().includes(q) ||
        c.comandaCode.toLowerCase().includes(q) ||
        (c.playerDcode && c.playerDcode.toLowerCase().includes(q))
    );
  }, [eligibleReturns, searchQuery]);

  const lockerTiers = useMemo(() => {
    return (lockerState.tiers || []).map((tier) => {
      const availableCount = (lockerState.lockers || []).filter(
        (l) => l.tierId === tier.id && l.status === 'AVAILABLE' && !l.reservedUntil
      ).length;
      return {
        ...tier,
        availableCount
      };
    });
  }, [lockerState.tiers, lockerState.lockers]);

  const additionalCatalog = useMemo(() => {
    return (menuState.menuItems || []).filter(
      (item) => item.isAvailable && (item.kind === 'ADDITIONAL' || item.group === 'Adicionais' || item.group === 'Serviços')
    );
  }, [menuState.menuItems]);

  const handleSelectComanda = (comanda) => {
    void release();
    setSelectedComanda(comanda);
    setSelectedTierId(null);
    setSelectedLocker(null);
    setNfcLinked(false);
    setNfcData(null);
    setNfcError('');
    nfcReaderRef.current.stopScanning();
    setAppliedVoucher(null);
    setVoucherError('');
    setAdditionalQuantities({});
    setExpandedSection('lockers');
    setApiError(null);
  };

  const handleClearSelection = () => {
    void release();
    setSelectedComanda(null);
    setSelectedTierId(null);
    setSelectedLocker(null);
    setNfcLinked(false);
    setNfcData(null);
    setNfcError('');
    nfcReaderRef.current.stopScanning();
    setSearchQuery('');
    setAppliedVoucher(null);
    setVoucherError('');
    setAdditionalQuantities({});
    setExpandedSection('lockers');
    setApiError(null);
  };

  const selectedTier = useMemo(() => {
    if (selectedLocker) {
      return lockerTiers.find((t) => t.id === selectedLocker.tierId) || null;
    }
    if (selectedTierId) {
      return lockerTiers.find((t) => t.id === selectedTierId) || null;
    }
    return null;
  }, [lockerTiers, selectedTierId, selectedLocker]);

  const selectSpecificLocker = async (locker) => {
    if (!locker) return false;
    try {
      if (!(await reserve(locker))) return false;
      setSelectedLocker(locker);
      setSelectedTierId(locker.tierId);
      setApiError(null);
      return true;
    } catch (err) {
      setApiError(err.response?.data?.error || 'Não foi possível reservar o armário.');
      return false;
    }
  };

  const clearLockerSelection = () => {
    void release();
    setSelectedLocker(null);
    setSelectedTierId(null);
  };

  const selectLockerTier = (tierId) => {
    if (selectedTierId === tierId) return clearLockerSelection();
    const locker = lockerState.lockers.find((item) =>
      item.tierId === tierId && item.status === 'AVAILABLE' && !item.reservedUntil
    );
    return selectSpecificLocker(locker);
  };

  const updateAdditionalQty = (id, delta) => {
    setAdditionalQuantities((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const mergeMenuSelection = (cartMap) => {
    if (!cartMap) return;
    Object.entries(cartMap).forEach(([productId, qty]) => {
      if (!qty || qty <= 0) return;
      const product = additionalCatalog.find((p) => p.id === productId);
      if (product) {
        updateAdditionalQty(productId, qty);
      }
    });
  };

  const oldLockerPrice = selectedComanda ? Number(selectedComanda.oldLockerPrice || 0) : 0;
  const lockerDiff = selectedTier ? Math.max(0, Number((Number(selectedTier.price || 0) - oldLockerPrice).toFixed(2))) : 0;
  const wristbandCharge = nfcEnabled && nfcLinked
    ? (eligibleData?.wristbandDeposit ?? (systemState.settings?.lostCardFeeActive ? parseFloat(systemState.settings.lostCardFeeValue || 0) : 0))
    : 0;

  const voucherFreeItems = useMemo(
    () => appliedVoucher?.effect?.freeItems || [],
    [appliedVoucher]
  );

  const freeAllowanceByProductId = useMemo(() => {
    const map = new Map();
    voucherFreeItems.forEach((fi) => {
      map.set(fi.productId, (map.get(fi.productId) || 0) + (fi.quantity || 1));
    });
    return map;
  }, [voucherFreeItems]);

  const processedAdditionals = useMemo(() => {
    return Object.entries(additionalQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const ref = additionalCatalog.find((i) => i.id === id);
        if (!ref) return null;
        const freeQuota = freeAllowanceByProductId.get(id) || 0;
        const freeQty = Math.min(qty, freeQuota);
        const paidQty = qty - freeQty;
        return {
          id: `add-${id}`,
          productId: id,
          label: ref.name,
          category: ref.category,
          qty,
          freeQty,
          unitPrice: ref.price,
          subtotal: Number((ref.price * paidQty).toFixed(2)),
          isFree: paidQty === 0,
          itemType: 'additional'
        };
      })
      .filter(Boolean);
  }, [additionalQuantities, additionalCatalog, freeAllowanceByProductId]);

  const additionalsSubtotal = useMemo(() => {
    return processedAdditionals.reduce((sum, i) => sum + i.subtotal, 0);
  }, [processedAdditionals]);

  const applyVoucher = useCallback(async (rawCode) => {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return false;

    setIsValidatingVoucher(true);
    setVoucherError('');

    try {
      const itemsPayload = processedAdditionals.map((i) => ({
        productId: i.productId,
        name: i.label,
        category: i.category,
        quantity: i.qty,
        unitPrice: i.unitPrice
      }));

      const res = await api.post('/vouchers/validate', {
        code: clean,
        entryPrice: 0,
        lockerPrice: lockerDiff,
        consumptionSubtotal: additionalsSubtotal,
        items: itemsPayload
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
  }, [lockerDiff, additionalsSubtotal, processedAdditionals]);

  const removeVoucher = () => {
    setAppliedVoucher(null);
    setVoucherError('');
  };

  const discountAmt = useMemo(() => {
    if (!appliedVoucher?.voucher) return 0;
    const v = appliedVoucher.voucher;
    const val = Number(v.value || 0);
    let base = 0;
    if (v.appliesTo === 'LOCKER') base = lockerDiff;
    else if (v.appliesTo === 'CONSUMPTION') base = additionalsSubtotal;
    else if (v.appliesTo === 'TOTAL') base = lockerDiff + additionalsSubtotal;

    if (v.benefitType === 'vip') return base;
    if (v.benefitType === 'percent') return Number(((base * Math.min(100, Math.max(0, val))) / 100).toFixed(2));
    if (v.benefitType === 'fixed') return Math.min(base, Math.max(0, val));
    if (v.benefitType === 'fixed_price') return Math.max(0, base - val);
    return 0;
  }, [appliedVoucher, lockerDiff, additionalsSubtotal]);

  const grandTotal = useMemo(() => {
    if (!selectedComanda) return 0;
    return Number(Math.max(0, lockerDiff + wristbandCharge + additionalsSubtotal - discountAmt).toFixed(2));
  }, [selectedComanda, lockerDiff, wristbandCharge, additionalsSubtotal, discountAmt]);

  const displayItems = useMemo(() => {
    const list = [];
    if (selectedComanda) {
      list.push({
        id: 'ret-entry',
        label: 'Isenção de Entrada',
        note: `Benefício Retorno (${returnTimeLabel})`,
        qty: 1,
        subtotal: 0,
        isFree: true,
        itemType: 'base',
        baseKind: 'return_entry',
        noteKind: 'return_benefit',
        returnTimeLabel
      });
      if (selectedTier) {
        const label = selectedLocker
          ? `Armário #${selectedLocker.number} (${selectedTier.name})`
          : `Armário Tam. ${selectedTier.name}`;
        list.push({
          id: 'ret-locker',
          label,
          note: lockerDiff > 0 ? `Diferença (Anterior: ${selectedComanda.oldLockerTierName})` : 'Sem diferença de valor',
          qty: 1,
          subtotal: lockerDiff,
          isFree: lockerDiff === 0,
          itemType: 'base',
          baseKind: 'locker',
          lockerNumber: selectedLocker?.number || null,
          lockerTierName: selectedTier.name || '',
          noteKind: lockerDiff > 0 ? 'locker_diff' : 'locker_no_diff',
          oldLockerTierName: selectedComanda.oldLockerTierName || '?'
        });
      }
      if (nfcEnabled && nfcLinked && wristbandCharge > 0) {
        list.push({
          id: 'ret-nfc',
          label: 'Nova Pulseira NFC',
          qty: 1,
          subtotal: wristbandCharge,
          isDeposit: true,
          itemType: 'deposit',
          baseKind: 'return_wristband'
        });
      }
    }
    return [...list, ...processedAdditionals];
  }, [selectedComanda, returnTimeLabel, selectedTier, selectedLocker, lockerDiff, nfcEnabled, nfcLinked, wristbandCharge, processedAdditionals]);

  const clientLocale = normalizeClientLocale(selectedComanda?.locale);

  const syncPayload = JSON.stringify({
    mode: 'retorno',
    locale: clientLocale,
    guestName: selectedComanda?.guestName || '',
    nfcLinked,
    comandaCode: selectedComanda?.comandaCode || '',
    items: displayItems,
    discountAmt,
    discountLabel: appliedVoucher ? `Voucher (${appliedVoucher.code})` : 'Desconto',
    voucherCodeOrName: appliedVoucher ? appliedVoucher.code : '',
    grandTotal,
    remaining: grandTotal,
    totalPaid: 0,
    change: 0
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

  const launchReturnMutation = useMutation({
    mutationFn: async () => {
      if (!shiftId) throw new Error('Turno não identificado.');

      const additionalItems = processedAdditionals.map((i) => ({
        productId: i.productId,
        quantity: i.qty
      }));

      const payload = {
        checkInId: selectedComanda.id,
        shiftId,
        nfcHash: nfcEnabled ? nfcData : null,
        lockerId: selectedLocker?.id || null,
        lockerDraftId: hold?.draftId,
        lockerTierId: selectedTier?.id || null,
        voucherCode: appliedVoucher?.code || null,
        items: additionalItems
      };

      const res = await api.post('/returns/reopen', payload);
      return res.data.summary;
    },
    onSuccess: (snapshot) => {
      queryClient.invalidateQueries({ queryKey: ['eligible-returns', unitId] });
      queryClient.invalidateQueries({ queryKey: ['active-checkins', unitId] });
      queryClient.invalidateQueries({ queryKey: ['current-shift'] });
      queryClient.invalidateQueries({ queryKey: ['lockers'] });
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });

      handleClearSelection();
      setIsCardHovered(false);
      setRemainingMs(CONFIRMATION_DURATION_MS);
      setConfirmationData(snapshot);
    },
    onError: (err) => {
      setApiError(err.response?.data?.error || err.message || 'Erro ao confirmar retorno.');
    }
  });

  const hasLockerSelected = Boolean(hold && selectedLocker?.id === hold.lockerId);
  const hasValidNfc = !nfcEnabled || nfcLinked;
  const canLaunch =
    returnsEnabled &&
    Boolean(selectedComanda) &&
    hasLockerSelected &&
    hasValidNfc &&
    !holdPending &&
    !launchReturnMutation.isPending;

  const handleLaunchReturn = () => {
    if (!canLaunch) return;
    setApiError(null);
    launchReturnMutation.mutate();
  };

  return {
    state: {
      returnsEnabled,
      returnTimeLimit,
      returnTimeLabel,
      isLoadingReturns,
      searchQuery,
      filteredReturns,
      selectedComanda,
      nfcEnabled,
      nfcLinked,
      nfcData,
      isValidatingNfc,
      nfcError,
      nfcReader,
      lockerTiers,
      selectedTierId,
      selectedTier,
      selectedLocker,
      hasLockerSelected,
      lockerDiff,
      wristbandCharge,
      additionalCatalog,
      appliedVoucher,
      voucherError,
      isValidatingVoucher,
      voucherFreeItems,
      discountAmt,
      processedAdditionals,
      grandTotal,
      canLaunch,
      expandedSection,
      additionalSearch,
      showAdditionalSearch,
      additionalQuantities,
      confirmationData,
      remainingMs,
      isCardHovered,
      apiError
    },
    actions: {
      setSearchQuery,
      handleSelectComanda,
      handleClearSelection,
      verifyAndLinkWristband,
      unlinkWristband: () => {
        setNfcLinked(false);
        setNfcData(null);
        setNfcError('');
      },
      selectLockerTier,
      selectSpecificLocker,
      clearLockerSelection,
      applyVoucher,
      removeVoucher,
      handleLaunchReturn,
      setExpandedSection,
      setAdditionalSearch,
      setShowAdditionalSearch,
      updateAdditionalQty,
      mergeMenuSelection,
      setConfirmationData,
      setRemainingMs,
      setIsCardHovered
    },
    drags: { comandaScrollDrag, additionalsDrag },
    mutations: { launchReturnMutation }
  };
}
