import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useLockers } from '../armarios/useLockers';
import { useLockerHold } from '../armarios/useLockerHold';
import { useMenu } from '../cardapio/useMenu';
import { useSystem } from '../sistemas/useSystem';
import { useNfcReader } from '../../hooks/useNfcReader';
import { normalizeClientLocale } from '../../utils/clientDisplayI18n';

const CONFIRMATION_DURATION_MS = 10000;

export function formatCurrency(val) {
  return `R$ ${(Number(val) || 0).toFixed(2).replace('.', ',')}`;
}

function pickRandomAvailableLocker(lockers, tierId, excludeLockerId = null) {
  const available = (lockers || []).filter(
    (l) => l.tierId === tierId && l.status === 'AVAILABLE' && !l.reservedUntil
  );
  if (available.length === 0) return null;
  const pool =
    excludeLockerId && available.length > 1
      ? available.filter((l) => l.id !== excludeLockerId)
      : available;
  const index = Math.floor(Math.random() * pool.length);
  return pool[index] || null;
}

export function useDragScroll(axis = 'x') {
  const containerRef = useRef(null);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const dragState = useRef({ isDown: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0, hasDragged: false });

  const updateScrollState = useCallback(() => {
    const el = containerRef.current;
    if (!el || axis !== 'x') return;
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, [axis]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || axis !== 'x') return;
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [axis, updateScrollState]);

  const onMouseDown = (e) => {
    if (e.button !== 0 || !containerRef.current) return;
    dragState.current = {
      isDown: true,
      startX: e.pageX,
      startY: e.pageY,
      scrollLeft: containerRef.current.scrollLeft,
      scrollTop: containerRef.current.scrollTop,
      hasDragged: false
    };
  };

  const onMouseMove = (e) => {
    if (!dragState.current.isDown || !containerRef.current) return;
    const dx = e.pageX - dragState.current.startX;
    const dy = e.pageY - dragState.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) dragState.current.hasDragged = true;
    if (dragState.current.hasDragged) {
      e.preventDefault();
      if (axis === 'x') {
        containerRef.current.scrollLeft = dragState.current.scrollLeft - dx;
        updateScrollState();
      } else {
        containerRef.current.scrollTop = dragState.current.scrollTop - dy;
      }
    }
  };

  const stopDrag = () => { dragState.current.isDown = false; };
  const onClickCapture = (e) => {
    if (dragState.current.hasDragged) {
      e.stopPropagation();
      e.preventDefault();
      dragState.current.hasDragged = false;
    }
  };

  return {
    canScrollRight,
    scrollProps: {
      ref: containerRef,
      onScroll: updateScrollState,
      onMouseDown,
      onMouseMove,
      onMouseUp: stopDrag,
      onMouseLeave: stopDrag,
      onClickCapture
    }
  };
}

export function useCheckIn(unitId, shiftId) {
  const queryClient = useQueryClient();

  const { state: systemState } = useSystem();
  const { state: lockerState } = useLockers();
  const { state: menuState } = useMenu();

  const [accessMode, setAccessMode] = useState('name');
  const [guestName, setGuestName] = useState('');
  const [clientLocale, setClientLocaleState] = useState('pt');
  const [usernameQuery, setUsernameQuery] = useState('');
  const [linkedClient, setLinkedClient] = useState(null);
  const [isLookingUpClient, setIsLookingUpClient] = useState(false);
  const [clientLookupError, setClientLookupError] = useState('');

  const [preparedSession, setPreparedSession] = useState(null);
  const [isPreparing, setIsPreparing] = useState(false);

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

  const [manualVoucher, setAppliedVoucher] = useState(null);
  const [groupMembers, setGroupMembers] = useState([]);
  const [groupCampaign, setGroupCampaign] = useState(null);
  const [endingGroup, setEndingGroup] = useState(false);
  const groupStep = groupCampaign ? {
    stage: groupMembers.length + 1,
    total: groupCampaign.effect.admissionGroupSize,
    name: groupCampaign.name
  } : null;
  const appliedVoucher = useMemo(() => groupCampaign ? {
    ...groupCampaign,
    id: null,
    code: null,
    voucher: { appliesTo: 'ENTRY', benefitType: 'percent', value: groupCampaign.voucher.rules.companionDiscountPercent ?? 100 },
    effect: { badgeLabel: `Pessoa ${groupMembers.length + 1} de ${groupCampaign.effect.admissionGroupSize}` }
  } : manualVoucher, [groupCampaign, groupMembers.length, manualVoucher]);

  const [voucherError, setVoucherError] = useState('');
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);
  const pendingVoucherRef = useRef(null);

  const [confirmationData, setConfirmationData] = useState(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [isCardHovered, setIsCardHovered] = useState(false);
  const [apiError, setApiError] = useState(null);

  const additionalsDrag = useDragScroll('x');
  const comandaScrollDrag = useDragScroll('y');

  const setClientLocale = useCallback((nextLocale) => {
    setClientLocaleState(normalizeClientLocale(nextLocale));
  }, []);

  const nfcEnabled = preparedSession?.nfcEnabled ?? (systemState.settings?.nfcEnabled ?? true);
  const isGuestActive = guestName.trim().length > 0;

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
    enabled: nfcEnabled,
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
    if (!isGuestActive) {
      setPreparedSession(null);
      setAppliedVoucher(null);
      setVoucherError('');
      return;
    }

    if (preparedSession) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsPreparing(true);
      try {
        const res = await api.get('/checkin/prepare');
        if (!cancelled) {
          setPreparedSession(res.data);
        }
      } catch (err) {
        if (!cancelled) {
          setApiError(err.response?.data?.error || 'Erro ao preparar comanda.');
        }
      } finally {
        if (!cancelled) setIsPreparing(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isGuestActive, preparedSession]);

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

  const { hold, pending: holdPending, reserve, release, park, releaseParked, restoreParked, refreshParked } = useLockerHold(shiftId, () => {
    setSelectedLocker(null);
    setSelectedTierId(null);
    setApiError('A reserva do armário expirou. Selecione novamente.');
  });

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
    if (!locker || groupMembers.some(({ payload }) => payload.lockerId === locker.id)) return false;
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

  const selectLockerTier = (tierId) => {
    const freeLockers = (lockerState.lockers || []).filter((locker) => !groupMembers.some(({ payload }) => payload.lockerId === locker.id));
    const picked = pickRandomAvailableLocker(freeLockers, tierId, selectedLocker?.id);
    if (picked) return selectSpecificLocker(picked);
    return false;
  };

  const clearLockerSelection = () => {
    void release();
    setSelectedLocker(null);
    setSelectedTierId(null);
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

  const entryPrice = isGuestActive && preparedSession ? preparedSession.entryPrice : 0;
  const lockerPrice = selectedTier ? Number(selectedTier.price) || 0 : 0;
  const wristbandCharge = nfcEnabled && nfcLinked
    ? (preparedSession?.wristbandDeposit ?? (systemState.settings?.lostCardFeeActive ? parseFloat(systemState.settings.lostCardFeeValue || 0) : 0))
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

  const applyVoucher = useCallback(async (rawInput, options = {}) => {
    const isObj = rawInput && typeof rawInput === 'object';
    const cleanCode = isObj
      ? String(rawInput.code || '').trim().toUpperCase()
      : String(rawInput || '').trim().toUpperCase();
    const cleanVoucherId = isObj ? String(rawInput.voucherId || rawInput.id || '').trim() : '';
    const resolvedClientId = options.clientAccountId ?? (isObj ? rawInput.clientAccountId : null) ?? linkedClient?.id ?? null;

    if (!cleanCode && !cleanVoucherId) return false;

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
        code: cleanCode || undefined,
        voucherId: cleanVoucherId || undefined,
        clientAccountId: resolvedClientId || undefined,
        operation: 'checkin',
        entryPrice: preparedSession?.entryPrice ?? 0,
        lockerPrice,
        consumptionSubtotal: additionalsSubtotal,
        items: itemsPayload
      });

      const v = res.data.voucher;
      setAppliedVoucher({
        id: v.id,
        code: v.code || null,
        name: v.name || v.code || 'Voucher',
        description: String(v.description || v.rules?.description || '').trim(),
        criteriaLabel: v.criteriaLabel || null,
        voucher: v,
        effect: res.data.effect
      });

      if (v.reservedForName && !guestName.trim()) {
        setGuestName(v.reservedForName);
      }

      return true;
    } catch (err) {
      setAppliedVoucher(null);
      setVoucherError(err.response?.data?.error || 'Voucher inválido ou expirado.');
      return false;
    } finally {
      setIsValidatingVoucher(false);
    }
  }, [preparedSession, lockerPrice, additionalsSubtotal, processedAdditionals, guestName, linkedClient?.id]);

  const lookupClientByUsername = useCallback(async (rawUsername) => {
    const clean = String(rawUsername || '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase();

    if (!clean) return false;

    setIsLookingUpClient(true);
    setClientLookupError('');
    setApiError(null);

    try {
      const res = await api.get(`/checkin/client/${encodeURIComponent(clean)}`);
      const { client, autoVoucher, eligibleVouchers = [] } = res.data;

      setLinkedClient({
        ...client,
        autoVoucher: autoVoucher || null,
        eligibleVouchers
      });
      setUsernameQuery(client.username);

      if (client.isBlocked) {
        setGuestName('');
        setAppliedVoucher(null);
        return false;
      }

      setGuestName(client.fullName);

      if (autoVoucher && !groupStep) {
        const target = {
          voucherId: autoVoucher.id,
          code: autoVoucher.code,
          clientAccountId: client.id
        };
        if (preparedSession) {
          applyVoucher(target);
        } else {
          pendingVoucherRef.current = target;
        }
      } else {
        setAppliedVoucher(null);
      }

      return true;
    } catch (err) {
      setLinkedClient(null);
      setClientLookupError(err.response?.data?.error || 'Cliente não encontrado.');
      return false;
    } finally {
      setIsLookingUpClient(false);
    }
  }, [preparedSession, applyVoucher, groupStep]);

  const clearLinkedClient = useCallback(() => {
    setLinkedClient(null);
    setUsernameQuery('');
    setClientLookupError('');
    setGuestName('');
    setAppliedVoucher(null);
    setVoucherError('');
  }, []);

  const toggleAccessMode = useCallback(() => {
    setAccessMode((prev) => {
      const next = prev === 'name' ? 'username' : 'name';
      setLinkedClient(null);
      setUsernameQuery('');
      setClientLookupError('');
      setGuestName('');
      setAppliedVoucher(null);
      setVoucherError('');
      return next;
    });
  }, []);

  useEffect(() => {
    if (preparedSession && pendingVoucherRef.current) {
      const pending = pendingVoucherRef.current;
      pendingVoucherRef.current = null;
      applyVoucher(pending);
    }
  }, [preparedSession, applyVoucher]);

  const removeVoucher = async () => {
    if (groupStep) {
      await restoreFirstPerson();
      return;
    }
    setAppliedVoucher(null);
    setVoucherError('');
  };

  const discountAmt = useMemo(() => {
    if (!appliedVoucher?.voucher) return 0;
    const v = appliedVoucher.voucher;
    const val = Number(v.value || 0);
    let base = entryPrice;
    if (v.appliesTo === 'LOCKER') base = lockerPrice;
    else if (v.appliesTo === 'CONSUMPTION') base = additionalsSubtotal;
    else if (v.appliesTo === 'TOTAL') base = entryPrice + lockerPrice + additionalsSubtotal;

    if (v.benefitType === 'vip') return base;
    if (v.benefitType === 'percent') return Number(((base * Math.min(100, Math.max(0, val))) / 100).toFixed(2));
    if (v.benefitType === 'fixed') return Math.min(base, Math.max(0, val));
    if (v.benefitType === 'fixed_price') return Math.max(0, base - val);
    if (v.benefitType === 'companion_entry') {
      const primaryPct = Number(v.rules?.primaryDiscountPercent || 0);
      return primaryPct > 0 ? Number(((entryPrice * Math.min(100, primaryPct)) / 100).toFixed(2)) : 0;
    }
    return 0;
  }, [appliedVoucher, entryPrice, lockerPrice, additionalsSubtotal]);

  const grandTotal = useMemo(() => {
    return Number(
      Math.max(0, entryPrice + lockerPrice + wristbandCharge + additionalsSubtotal - discountAmt).toFixed(2)
    );
  }, [entryPrice, lockerPrice, wristbandCharge, additionalsSubtotal, discountAmt]);

  const resetForm = useCallback(() => {
    setAccessMode('name');
    setGuestName('');
    setClientLocaleState('pt');
    setUsernameQuery('');
    setLinkedClient(null);
    setClientLookupError('');
    setPreparedSession(null);
    setNfcLinked(false);
    setNfcData(null);
    setNfcError('');
    nfcReaderRef.current.stopScanning();
    setSelectedTierId(null);
    setSelectedLocker(null);
    setExpandedSection('lockers');
    setAdditionalQuantities({});
    setAppliedVoucher(null);
    setVoucherError('');
    setApiError(null);
  }, []);

  const makePayload = () => ({
    guestName: guestName.trim(),
    locale: clientLocale,
    clientAccountId: linkedClient?.id || null,
    nfcHash: nfcEnabled ? nfcData : null,
    lockerId: selectedLocker?.id || null,
    lockerDraftId: hold?.draftId,
    lockerTierId: selectedTier?.id || null,
    items: processedAdditionals.map((item) => ({ productId: item.productId, quantity: item.qty }))
  });

  const restoreFirstPerson = async () => {
    if (!groupStep || holdPending || endingGroup || launchMutation.isPending) return;
    setEndingGroup(true);
    const first = groupMembers[0];
    try {
      await release();
      await releaseParked(first.hold?.draftId);
      const reserved = await restoreParked(first.hold);
      pendingVoucherRef.current = null;
      resetForm();
      setGroupMembers([]);
      setGroupCampaign(null);
      setGuestName(first.payload.guestName);
      setClientLocaleState(first.payload.locale);
      setAccessMode(first.accessMode);
      setLinkedClient(first.linkedClient);
      setUsernameQuery(first.usernameQuery);
      setPreparedSession(first.preparedSession);
      setNfcData(first.payload.nfcHash);
      setNfcLinked(Boolean(first.payload.nfcHash));
      setAdditionalQuantities(first.additionalQuantities);
      if (reserved) {
        setSelectedLocker(first.selectedLocker);
        setSelectedTierId(first.selectedTierId);
      } else {
        setApiError('O armário anterior não está mais reservado. Selecione um armário para a primeira pessoa.');
      }
    } finally {
      setEndingGroup(false);
    }
  };

  const endGroup = async () => {
    if (!groupStep) return true;
    if (endingGroup || holdPending || launchMutation.isPending) return false;
    if (!window.confirm('Fechar e descartar o rascunho inteiro do grupo? Nenhuma entrada foi registrada.')) return false;
    setEndingGroup(true);
    try {
      await release();
      await releaseParked();
      setGroupMembers([]);
      setGroupCampaign(null);
      resetForm();
      return true;
    } finally {
      setEndingGroup(false);
    }
  };

  const launchMutation = useMutation({
    mutationFn: async () => {
      if (!shiftId) throw new Error('Turno não identificado.');

      const person = makePayload();
      let payload;
      if (groupStep) {
        try {
          await refreshParked();
        } catch {
          throw new Error('Uma reserva anterior não pôde ser renovada. Nenhuma entrada foi registrada. Remova o cupom para voltar à primeira pessoa.');
        }
        payload = {
          shiftId, voucherCode: groupCampaign.code, voucherId: groupCampaign.id,
          members: [...groupMembers.map(({ payload }) => payload), person]
        };
      } else {
        payload = { ...person, shiftId, voucherCode: appliedVoucher?.code || null, voucherId: appliedVoucher?.id || null };
      }

      const res = await api.post('/checkin', payload);

      return {
        checkInApiId: res.data.checkIn.id,
        guestName: res.data.summary.guestName,
        locale: res.data.summary.locale || clientLocale,
        comandaCode: res.data.summary.comandaCode,
        lockerNumber: res.data.summary.lockerNumber,
        lockerLabel: res.data.summary.lockerLabel,
        totalAmount: res.data.summary.totalAmount,
        nfcLinked: res.data.summary.nfcLinked,
        group: res.data.group || null
      };
    },
    onSuccess: (snapshot) => {
      void release();
      void releaseParked();
      queryClient.invalidateQueries({ queryKey: ['active-checkins', unitId] });
      queryClient.invalidateQueries({ queryKey: ['current-shift'] });
      queryClient.invalidateQueries({ queryKey: ['lockers'] });
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['voucherChildren'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });

      pendingVoucherRef.current = null;
      resetForm();
      setGroupCampaign(null);
      setGroupMembers([]);
      setIsCardHovered(false);
      setRemainingMs(CONFIRMATION_DURATION_MS);
      setConfirmationData(snapshot);
    },
    onError: (err) => {
      setApiError(err.response?.data?.error || err.message || 'Erro ao processar Check-in.');
    }
  });

  const hasLockerSelected = Boolean(hold && selectedLocker?.id === hold.lockerId);
  const hasValidNfc = !nfcEnabled || nfcLinked;
  const isClientBlocked = Boolean(linkedClient?.isBlocked);

  const canLaunch =
    isGuestActive &&
    !isClientBlocked &&
    Boolean(preparedSession?.comandaCode) &&
    hasLockerSelected &&
    hasValidNfc &&
    !endingGroup &&
    !holdPending &&
    !launchMutation.isPending;

  const handleLaunch = () => {
    if (!canLaunch) return;
    setApiError(null);
    const person = makePayload();
    const sameParticipant = groupMembers.some(({ payload }) =>
      (person.nfcHash && payload.nfcHash === person.nfcHash) ||
      (person.clientAccountId && payload.clientAccountId === person.clientAccountId)
    );
    if (sameParticipant) {
      setApiError('Cada pessoa do grupo precisa de um cadastro e uma pulseira diferentes, quando usados.');
      return;
    }
    const total = groupStep?.total || appliedVoucher?.effect?.admissionGroupSize || 1;
    if (groupMembers.length + 1 < total) {
      if (!park()) return;
      setGroupCampaign(groupCampaign || manualVoucher);
      setGroupMembers([...groupMembers, {
        payload: person, hold, accessMode, usernameQuery, linkedClient, preparedSession,
        selectedLocker, selectedTierId, additionalQuantities
      }]);
      pendingVoucherRef.current = null;
      resetForm();
      return;
    }
    launchMutation.mutate();
  };

  const displayItems = useMemo(() => {
    const list = [];
    if (isGuestActive && preparedSession) {
      list.push({
        id: 'base-entry',
        label: 'Entrada',
        qty: 1,
        subtotal: entryPrice,
        itemType: 'base',
        baseKind: 'entry'
      });
    }
    if (selectedTier) {
      const label = selectedLocker
        ? `Armário #${selectedLocker.number} (${selectedTier.name})`
        : `Armário ${selectedTier.name}`;
      list.push({
        id: 'base-locker',
        label,
        qty: 1,
        subtotal: lockerPrice,
        itemType: 'base',
        baseKind: 'locker',
        lockerNumber: selectedLocker?.number || null,
        lockerTierName: selectedTier.name || ''
      });
    }
    if (nfcEnabled && nfcLinked && wristbandCharge > 0) {
      list.push({
        id: 'base-nfc',
        label: 'Pulseira NFC',
        qty: 1,
        subtotal: wristbandCharge,
        isDeposit: true,
        itemType: 'deposit',
        baseKind: 'wristband'
      });
    }
    list.push(...processedAdditionals);
    return list;
  }, [isGuestActive, preparedSession, entryPrice, selectedTier, selectedLocker, lockerPrice, nfcEnabled, nfcLinked, wristbandCharge, processedAdditionals]);

  const syncPayload = JSON.stringify({
    mode: 'checkin',
    locale: clientLocale,
    guestName,
    nfcLinked,
    comandaCode: preparedSession?.comandaCode || '',
    lockerLabel: selectedLocker ? `#${selectedLocker.number} (${selectedTier?.name || ''})` : (selectedTier?.name || ''),
    items: displayItems,
    discountAmt,
    discountLabel: appliedVoucher ? `Voucher (${appliedVoucher.code || appliedVoucher.name})` : 'Desconto',
    voucherCodeOrName: appliedVoucher ? (appliedVoucher.code || appliedVoucher.name) : '',
    grandTotal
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

  return {
    state: {
      accessMode,
      clientLocale,
      usernameQuery,
      linkedClient,
      isLookingUpClient,
      clientLookupError,
      comandaCode: preparedSession?.comandaCode || '',
      priceRuleLabel: preparedSession?.priceRuleLabel || '',
      entryPrice,
      isGuestActive,
      isPreparing,
      guestName,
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
      lockerPrice,
      wristbandCharge,
      additionalCatalog,
      appliedVoucher,
      voucherError,
      isValidatingVoucher,
      voucherFreeItems,
      groupStep,
      groupPrepared: groupMembers.length,
      endingGroup,
      discountAmt,
      processedAdditionals,
      grandTotal,
      hasLockerSelected,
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
      toggleAccessMode,
      setClientLocale,
      setUsernameQuery,
      lookupClientByUsername,
      clearLinkedClient,
      setGuestName,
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
      endGroup,
      setIsCardHovered,
      setConfirmationData,
      setRemainingMs,
      handleLaunch,
      setExpandedSection,
      setAdditionalSearch,
      setShowAdditionalSearch,
      updateAdditionalQty,
      mergeMenuSelection
    },
    drags: { comandaScrollDrag, additionalsDrag },
    mutations: { launchMutation }
  };
}
