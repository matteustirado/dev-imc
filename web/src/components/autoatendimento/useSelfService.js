import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useMenu } from '../cardapio/useMenu';
import { getMenuCategories } from '../cardapio/menuCategories';
import { useSystem } from '../sistemas/useSystem';
import { useNfcReader } from '../../hooks/useNfcReader';

export const SELF_SERVICE_GROUPS = ['Bebidas', 'Alimentação'];

const INACTIVITY_TIMEOUT_MS = 10000;
const SUCCESS_RESET_MS = 6000;

export function useSelfService(unitId) {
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

  const [isAwake, setIsAwake] = useState(false);
  const sessionRef = useRef(0);
  const awakeRef = useRef(false);
  const lookingUpRef = useRef(false);
  const wake = useCallback(() => {
    sessionRef.current += 1;
    awakeRef.current = true;
    setIsAwake(true);
  }, []);
  const [customerTab, setCustomerTab] = useState(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeGroup, setActiveGroup] = useState('Bebidas');
  const [activeCategory, setActiveCategory] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  const [detailItem, setDetailItem] = useState(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const [localCart, setLocalCart] = useState({});
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [orderConfirmation, setOrderConfirmation] = useState(null);

  const nfcEnabled = systemState.settings?.nfcEnabled ?? true;
  const selfServiceEnabled = systemState.settings?.selfServiceEnabled ?? true;

  const lookupCustomer = useCallback(async (rawIdentifier) => {
    const clean = String(rawIdentifier || '').trim();
    if (!clean || !awakeRef.current || lookingUpRef.current) return;

    const session = sessionRef.current;
    lookingUpRef.current = true;
    setIsLookingUp(true);
    setAuthError('');

    try {
      const response = await api.get(`/consumption/tab/${encodeURIComponent(clean)}`);
      if (session !== sessionRef.current) return;
      setCustomerTab(response.data);
      setLocalCart({});
      setOrderError('');
    } catch (err) {
      if (session !== sessionRef.current) return;
      setAuthError(err.response?.data?.error || 'Comanda ou pulseira não encontrada.');
    } finally {
      if (session === sessionRef.current) {
        lookingUpRef.current = false;
        setIsLookingUp(false);
      }
    }
  }, []);

  const nfcReader = useNfcReader({
    enabled: isAwake && !customerTab && nfcEnabled && selfServiceEnabled,
    onRead: lookupCustomer
  });
  const nfcReaderRef = useRef(nfcReader);
  nfcReaderRef.current = nfcReader;

  useEffect(() => {
    if (isAwake && !customerTab && nfcEnabled && selfServiceEnabled) {
      nfcReaderRef.current.startScanning();
    } else {
      nfcReaderRef.current.stopScanning();
    }
  }, [isAwake, customerTab, nfcEnabled, selfServiceEnabled]);

  const handleFinish = useCallback(() => {
    sessionRef.current += 1;
    awakeRef.current = false;
    lookingUpRef.current = false;
    setIsLookingUp(false);
    nfcReaderRef.current.stopScanning();
    setLocalCart({});
    setIsCommandOpen(false);
    setIsHistoryOpen(false);
    setCustomerTab(null);
    setAuthError('');
    setOrderError('');
    setOrderConfirmation(null);
    setSearchQuery('');
    setDetailItem(null);
    setIsGroupOpen(false);
    setActiveGroup('Bebidas');
    setActiveCategory('Todos');
    setIsAwake(false);
  }, []);

  useEffect(() => {
    if (!isAwake || orderConfirmation) return;

    let timeoutId;
    const resetTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(handleFinish, INACTIVITY_TIMEOUT_MS);
    };

    resetTimer();
    const events = customerTab || !nfcEnabled
      ? ['pointerdown', 'click', 'keydown', 'input', 'scroll', 'wheel', 'touchstart']
      : [];
    events.forEach((event) => document.addEventListener(event, resetTimer, true));

    return () => {
      clearTimeout(timeoutId);
      events.forEach((event) => document.removeEventListener(event, resetTimer, true));
    };
  }, [isAwake, customerTab, nfcEnabled, isLookingUp, orderConfirmation, handleFinish]);

  useEffect(() => {
    if (!orderConfirmation) return;
    const timer = setTimeout(() => {
      handleFinish();
    }, SUCCESS_RESET_MS);
    return () => clearTimeout(timer);
  }, [orderConfirmation, handleFinish]);

  const consumptionItems = useMemo(() => {
    return (menuState.menuItems || []).filter(
      (item) =>
        item.isAvailable && !item.isDraft &&
        item.kind !== 'ADDITIONAL' &&
        item.group !== 'Adicionais' &&
        item.group !== 'Serviços'
    );
  }, [menuState.menuItems]);

  const freeAllowanceMap = useMemo(() => {
    const map = new Map();
    (customerTab?.freeAllowances || []).forEach((allowance) => {
      map.set(allowance.productId, allowance.remainingQuota);
    });
    return map;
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

  const getEffectivePrice = useCallback((item) => {
    if (!item) return 0;
    if (customerTab?.isVip && item.vipPrice !== null && item.vipPrice !== undefined) {
      return Number(item.vipPrice);
    }
    return Number(item.price) || 0;
  }, [customerTab]);

  const filteredItems = useMemo(() => {
    let items = consumptionItems;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      items = items.filter(
        (i) => i.name.toLowerCase().includes(q) || i.description?.toLowerCase().includes(q)
      );
    } else {
      items = items.filter((i) => i.group === activeGroup);
      if (activeCategory !== 'Todos') {
        items = items.filter((i) => i.category === activeCategory);
      }
    }
    return items;
  }, [consumptionItems, activeGroup, activeCategory, searchQuery]);

  const updateQty = (id, delta) => {
    setOrderError('');
    setLocalCart((prev) => {
      const current = prev[id] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const cartLines = useMemo(() => {
    return Object.entries(localCart)
      .filter(([, qty]) => qty > 0)
      .map(([productId, qty]) => {
        const item = consumptionItems.find((i) => i.id === productId);
        if (!item) return null;

        const unitPrice = getEffectivePrice(item);
        const freeQuota = freeAllowanceMap.get(productId) || 0;
        const freeUnits = Math.min(qty, freeQuota);
        const paidUnits = qty - freeUnits;
        const subtotal = Number((unitPrice * paidUnits).toFixed(2));

        const autoPromo = getProductAutoPromo(item);
        let bonusQty = 0;
        let bonusLabel = '';
        if (autoPromo && paidUnits > 0) {
          const buyQty = Math.max(1, parseInt(autoPromo.rules?.buyQty, 10) || 1);
          const getQty = Math.max(1, parseInt(autoPromo.rules?.getQty, 10) || 1);
          bonusQty = Math.floor(paidUnits / buyQty) * getQty;
          bonusLabel = autoPromo.badgeLabel || 'DOUBLE';
        }

        return {
          productId,
          name: item.name,
          unitPrice,
          qty,
          freeUnits,
          paidUnits,
          subtotal,
          bonusQty,
          bonusLabel
        };
      })
      .filter(Boolean);
  }, [localCart, consumptionItems, getEffectivePrice, freeAllowanceMap, getProductAutoPromo]);

  const totalItems = useMemo(() => {
    return cartLines.reduce((acc, line) => acc + line.qty + line.bonusQty, 0);
  }, [cartLines]);

  const totalPrice = useMemo(() => {
    return Number(cartLines.reduce((acc, line) => acc + line.subtotal, 0).toFixed(2));
  }, [cartLines]);

  const limitExceeded = Boolean(
    customerTab?.consumptionLimit?.active &&
    totalPrice > Number(customerTab.consumptionLimit.remaining ?? 0)
  );

  const submitOrderMutation = useMutation({
    mutationFn: async () => {
      if (!customerTab?.checkInId) throw new Error('Cliente não identificado.');
      const itemsPayload = cartLines.map((line) => ({
        productId: line.productId,
        quantity: line.qty
      }));
      const response = await api.post('/consumption/order', {
        checkInId: customerTab.checkInId,
        items: itemsPayload,
        markDelivered: false
      });
      return response.data;
    },
    onSuccess: (data, session) => {
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
      queryClient.invalidateQueries({ queryKey: ['barQueue'] });
      if (session !== sessionRef.current) return;
      setLocalCart({});
      setIsCommandOpen(false);
      setOrderError('');
      setOrderConfirmation(data);
    },
    onError: (err, session) => {
      if (session !== sessionRef.current) return;
      setOrderError(err.response?.data?.error || err.message || 'Erro ao enviar pedido.');
    }
  });

  const handleConfirmOrder = () => {
    if (cartLines.length === 0 || limitExceeded || customerTab?.consumptionBlocked || submitOrderMutation.isPending) {
      return;
    }
    setOrderError('');
    submitOrderMutation.mutate(sessionRef.current);
  };

  return {
    state: {
      unitId,
      isAwake,
      selfServiceEnabled,
      nfcEnabled,
      nfcReader,
      customerTab,
      isLookingUp,
      authError,
      isLoadingMenu: menuState.isLoading,
      activeGroup,
      activeCategory,
      searchQuery,
      isGroupOpen,
      detailItem,
      isHistoryOpen,
      filteredItems,
      currentCategories: getMenuCategories(consumptionItems, activeGroup),
      freeAllowanceMap,
      localCart,
      cartLines,
      totalItems,
      totalPrice,
      limitExceeded,
      isCommandOpen,
      orderError,
      orderConfirmation
    },
    actions: {
      setIsAwake: wake,
      lookupCustomer,
      handleFinish,
      setActiveGroup,
      setActiveCategory,
      setSearchQuery,
      setIsGroupOpen,
      setDetailItem,
      setIsHistoryOpen,
      updateQty,
      setIsCommandOpen,
      handleConfirmOrder,
      getProductAutoPromo,
      getEffectivePrice
    },
    mutations: {
      submitOrderMutation
    }
  };
}