import { useState, useMemo, useCallback, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useDragScroll } from '../checkin/useCheckIn';
import { useMenu } from '../cardapio/useMenu';
import { useSystem } from '../sistemas/useSystem';
import { useNfcReader } from '../../hooks/useNfcReader';

export function useConsumption(unitId, shiftId) {
  const queryClient = useQueryClient();
  const { state: systemState } = useSystem();
  const { state: menuState } = useMenu();

  const { data: automaticPromotions = [] } = useQuery({
    queryKey: ['automaticPromotions'],
    queryFn: async () => {
      const response = await api.get('/vouchers/active-automatic');
      return response.data;
    },
    staleTime: 1000 * 60
  });

  const [searchComanda, setSearchComanda] = useState('');
  const [customerTab, setCustomerTab] = useState(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const [additionalSearch, setAdditionalSearch] = useState('');
  const [consumptionSearch, setConsumptionSearch] = useState('');

  const [additionalQuantities, setAdditionalQuantities] = useState({});
  const [consumptionQuantities, setConsumptionQuantities] = useState({});
  const [markDelivered, setMarkDelivered] = useState(false);

  const [orderError, setOrderError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const comandaScrollDrag = useDragScroll('y');

  const nfcEnabled = Boolean(systemState.settings?.nfcEnabled);

  const lookupCustomer = useCallback(async (rawIdentifier) => {
    const clean = String(rawIdentifier || '').trim();
    if (!clean) return;

    setIsLookingUp(true);
    setLookupError('');
    setOrderError('');
    setSuccessMessage('');

    try {
      const response = await api.get(`/consumption/tab/${encodeURIComponent(clean)}`);
      setCustomerTab(response.data);
      setSearchComanda(response.data.comandaCode);
      setMarkDelivered(false);
      setAdditionalQuantities({});
      setConsumptionQuantities({});
    } catch (err) {
      setCustomerTab(null);
      setLookupError(err.response?.data?.error || 'Comanda ou pulseira não encontrada.');
    } finally {
      setIsLookingUp(false);
    }
  }, []);

  const nfcReader = useNfcReader({
    enabled: nfcEnabled && !customerTab,
    onRead: lookupCustomer
  });

  useEffect(() => {
    if (!successMessage) return;
    const timer = setTimeout(() => setSuccessMessage(''), 4000);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const consumptionCatalog = useMemo(() => {
    return (menuState.menuItems || []).filter(
      (item) =>
        item.isAvailable &&
        !item.requiresNfcReplacement && item.kind !== 'ADDITIONAL' &&
        item.group !== 'Adicionais' &&
        item.group !== 'Serviços'
    );
  }, [menuState.menuItems]);

  const additionalCatalog = useMemo(() => {
    return (menuState.menuItems || []).filter(
      (item) =>
        item.isAvailable &&
        (item.kind === 'ADDITIONAL' || item.group === 'Adicionais' || item.group === 'Serviços')
    );
  }, [menuState.menuItems]);

  const freeAllowanceMap = useMemo(() => {
    const map = new Map();
    (customerTab?.freeAllowances || []).forEach((allowance) => {
      map.set(allowance.productId, allowance.remainingQuota);
    });
    return map;
  }, [customerTab]);

  const getEffectivePrice = useCallback((item) => {
    if (!item) return 0;
    if (customerTab?.isVip && item.vipPrice !== null && item.vipPrice !== undefined) {
      return Number(item.vipPrice);
    }
    return Number(item.price) || 0;
  }, [customerTab]);

  const getProductAutoPromo = useCallback((product) => {
    if (!product || !automaticPromotions.length) return null;
    for (const promo of automaticPromotions) {
      if (promo.benefitType !== 'buy_x_get_y') continue;
      if (promo.targetScope === 'ALL') return promo;
      if (promo.targetScope === 'CATEGORIES') {
        const match = (promo.targetCategories || []).some(
          (cat) => cat.toLowerCase() === String(product.category || '').toLowerCase()
        );
        if (match) return promo;
      } else if ((promo.productIds || []).includes(product.id)) {
        return promo;
      }
    }
    return null;
  }, [automaticPromotions]);

  const updateAdditionalQty = (id, delta) => {
    setOrderError('');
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

  const updateConsumptionQty = (id, delta) => {
    setOrderError('');
    setConsumptionQuantities((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const processedAdditionals = useMemo(() => {
    return Object.entries(additionalQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const ref = additionalCatalog.find((i) => i.id === id);
        if (!ref) return null;
        const unitPrice = getEffectivePrice(ref);
        const freeQuota = freeAllowanceMap.get(id) || 0;
        const freeUnits = Math.min(qty, freeQuota);
        const paidUnits = qty - freeUnits;
        return {
          id: `add-${id}`,
          productId: id,
          label: ref.name,
          category: ref.category,
          qty,
          freeUnits,
          subtotal: Number((unitPrice * paidUnits).toFixed(2)),
          isFree: paidUnits === 0,
          itemType: 'additional'
        };
      })
      .filter(Boolean);
  }, [additionalQuantities, additionalCatalog, getEffectivePrice, freeAllowanceMap]);

  const processedConsumption = useMemo(() => {
    return Object.entries(consumptionQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const ref = consumptionCatalog.find((i) => i.id === id);
        if (!ref) return null;
        const unitPrice = getEffectivePrice(ref);
        const freeQuota = freeAllowanceMap.get(id) || 0;
        const freeUnits = Math.min(qty, freeQuota);
        const paidUnits = qty - freeUnits;
        const autoPromo = getProductAutoPromo(ref);
        let bonusQty = 0;
        let bonusLabel = '';
        if (autoPromo && paidUnits > 0) {
          const buyQty = Math.max(1, parseInt(autoPromo.rules?.buyQty, 10) || 1);
          const getQty = Math.max(1, parseInt(autoPromo.rules?.getQty, 10) || 1);
          bonusQty = Math.floor(paidUnits / buyQty) * getQty;
          bonusLabel = autoPromo.badgeLabel || 'DOUBLE';
        }
        return {
          id: `cons-${id}`,
          productId: id,
          label: ref.name,
          category: ref.category,
          qty,
          freeUnits,
          bonusQty,
          bonusLabel,
          subtotal: Number((unitPrice * paidUnits).toFixed(2)),
          isFree: paidUnits === 0,
          itemType: 'consumption'
        };
      })
      .filter(Boolean);
  }, [consumptionQuantities, consumptionCatalog, getEffectivePrice, freeAllowanceMap, getProductAutoPromo]);

  const grandTotal = useMemo(() => {
    return Number(
      (
        processedAdditionals.reduce((sum, item) => sum + item.subtotal, 0) +
        processedConsumption.reduce((sum, item) => sum + item.subtotal, 0)
      ).toFixed(2)
    );
  }, [processedAdditionals, processedConsumption]);

  const limitExceeded = Boolean(
    customerTab?.consumptionLimit?.active &&
    grandTotal > Number(customerTab.consumptionLimit.remaining ?? 0)
  );

  const launchMutation = useMutation({
    mutationFn: async () => {
      if (!customerTab?.checkInId) throw new Error('Selecione uma comanda antes de lançar.');
      const itemsPayload = [
        ...processedConsumption.map((i) => ({ productId: i.productId, quantity: i.qty })),
        ...processedAdditionals.map((i) => ({ productId: i.productId, quantity: i.qty }))
      ];
      const response = await api.post('/consumption/order', {
        checkInId: customerTab.checkInId,
        shiftId: shiftId || null,
        items: itemsPayload,
        markDelivered
      });
      return response.data;
    },
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
      queryClient.invalidateQueries({ queryKey: ['menuItems'] });
      queryClient.invalidateQueries({ queryKey: ['barQueue'] });
      setAdditionalQuantities({});
      setConsumptionQuantities({});
      setOrderError('');
      setSuccessMessage(`Pedido lançado na comanda ${data.comandaCode} (${data.itemsCount} itens).`);
      if (customerTab?.comandaCode) {
        try {
          const refreshed = await api.get(`/consumption/tab/${encodeURIComponent(customerTab.comandaCode)}`);
          setCustomerTab(refreshed.data);
        } catch {
          setCustomerTab(null);
        }
      }
    },
    onError: (err) => {
      setOrderError(err.response?.data?.error || err.message || 'Erro ao lançar pedido.');
    }
  });

  const clearCustomer = () => {
    nfcReader.stopScanning();
    setCustomerTab(null);
    setSearchComanda('');
    setAdditionalSearch('');
    setConsumptionSearch('');
    setMarkDelivered(false);
    setLookupError('');
    setOrderError('');
    setSuccessMessage('');
    setAdditionalQuantities({});
    setConsumptionQuantities({});
  };

  const replaceWristbandMutation = useMutation({
    mutationFn: async ({ product, scannedTag, expectedPriceCents }) => {
      if (!customerTab?.checkInId) throw new Error('Busque uma comanda aberta.');
      const { data } = await api.post('/consumption/order', {
        checkInId: customerTab.checkInId,
        shiftId: shiftId || null,
        items: [{ productId: product.id, quantity: 1 }],
        tagReplacement: { expectedWristbandId: customerTab.wristbandId ?? null, scannedTag, expectedPriceCents }
      });
      return data;
    },
    onSuccess: (data) => {
      setCustomerTab((current) => current?.checkInId === customerTab?.checkInId ? {
        ...current, ...data.tagReplacement,
        tabTotal: Number(current.tabTotal || 0) + Number(data.totalAmount || 0),
        consumptionTotal: Number(current.consumptionTotal || 0) + Number(data.totalAmount || 0)
      } : current);
      queryClient.invalidateQueries({ queryKey: ['active-checkins'] });
      queryClient.invalidateQueries({ queryKey: ['menuItems'] });
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
    }
  });

  const hasItems = processedAdditionals.length > 0 || processedConsumption.length > 0;
  const canLaunch =
    Boolean(customerTab) &&
    !customerTab?.consumptionBlocked &&
    !limitExceeded &&
    hasItems &&
    !launchMutation.isPending && !replaceWristbandMutation.isPending;

  const handleLaunch = () => {
    if (!canLaunch) return;
    setOrderError('');
    launchMutation.mutate();
  };

  return {
    state: {
      unitId,
      searchComanda,
      customerTab,
      isLookingUp,
      lookupError,
      nfcEnabled,
      nfcReader,
      additionalSearch,
      consumptionSearch,
      additionalQuantities,
      consumptionQuantities,
      consumptionCatalog,
      additionalCatalog,
      freeAllowanceMap,
      processedAdditionals,
      processedConsumption,
      grandTotal,
      limitExceeded,
      markDelivered,
      orderError,
      successMessage,
      hasItems,
      canLaunch,
      isLoadingMenu: menuState.isLoading
    },
    actions: {
      setSearchComanda,
      lookupCustomer,
      refreshCustomer: async () => {
        if (!customerTab?.comandaCode) return;
        const { data } = await api.get(`/consumption/tab/${encodeURIComponent(customerTab.comandaCode)}`);
        setCustomerTab((current) => current?.checkInId === data.checkInId ? data : current);
      },
      clearCustomer,
      setAdditionalSearch,
      setConsumptionSearch,
      updateAdditionalQty,
      updateConsumptionQty,
      setMarkDelivered,
      handleLaunch,
      getProductAutoPromo,
      getEffectivePrice
    },
    drags: { comandaScrollDrag },
    mutations: { launchMutation, replaceWristbandMutation }
  };
}