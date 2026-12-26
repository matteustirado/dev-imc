import { openPdvOnSecondaryMonitor } from './utils/pdvDisplay';
import { subscribeOperationalRealtime } from './services/operationalRealtime';
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Dashboard } from './pages/Dashboard';
import { Developer } from './pages/Developer';
import { WorkspaceNavigation } from './components/dashboard/WorkspaceNavigation';
import { Operational } from './pages/Operational';
import { Procurement } from './pages/Procurement';
import { Marketing } from './pages/Marketing';
import { DjMode } from './pages/DjMode';
import { People } from './pages/People';
import { EmployeePortalModal } from './components/people/EmployeePortal';
import { canAccessEmployeePortal } from './components/people/EmployeePortalModel';
import { Jukebox } from './pages/Jukebox';
import { DjTerminalPlaceholder } from './pages/DjTerminalPlaceholder';
import { CustomerDisplay } from './pages/CustomerDisplay';
import { SelfService } from './pages/SelfService';
import { BarQueue } from './pages/BarQueue';
import { Login } from './pages/Login';
import {
  Moon,
  Sun,
  Bell,
  Bug,
  Printer,
  UsersRound,
  ChevronDown,
  Settings,
  MessageCircle,
  BriefcaseBusiness,
  X,
  Loader2,
  WifiOff,
  AlertTriangle,
  ShieldAlert,
  RefreshCw
} from 'lucide-react';
import { BugModal } from './components/suporte/BugModal';
import { ChatModal } from './components/chat/ChatModal';
import { NotificationPopover } from './components/notificacoes/NotificationPopover';
import { SettingsModal } from './components/configuracoes/SettingsModal';
import { HistoryModal } from './components/operacional/HistoryModal';
import { UserShiftMenu } from './components/caixa/UserShiftMenu';
import { FooterSystemStatus } from './components/common/FooterSystemStatus';
import { CopyrightFooter } from './components/common/CopyrightFooter';
import { useOperational } from './components/operacional/useOperational';
import { useChatSummary } from './components/chat/useChat';
import { useNotifications } from './components/notificacoes/useNotifications';
import {
  useProfile,
  DEFAULT_DAY_WALLPAPER,
  DEFAULT_NIGHT_WALLPAPER,
  playNotificationChime
} from './components/configuracoes/useProfile';
import { useSystemHealth } from './hooks/useSystemHealth';
import {useWorkspaceScrollGrab} from './hooks/useScrollGrab';
import { socket, useConnectionStore } from './store/connectionStore';
import { useChatStore } from './store/chatStore';
import { useNotificationStore } from './store/notificationStore';
import { api } from './services/api';
import { useModuleTutorials } from './components/tutorials/useModuleTutorials';
import { useCardTutorialTarget } from './components/tutorials/useCardTutorialTarget';
import { TutorialDialog } from './components/tutorials/TutorialDialog';
import {
  resolveEffectiveRole,
  getDefaultViewForUser,
  getAllowedViewsForUser,
  getModeMenuItems,
  isLockedDirectTerminal,
  resolveStaffWorkspace
} from './utils/rbac';

const LOGIN_DAY_WALLPAPER = '/assets/wallpapers/login-day.webp';
const LOGIN_NIGHT_WALLPAPER = '/assets/wallpapers/login-night.webp';

const PERSISTABLE_TERMINAL_VIEWS = [
  'pdv',
  'autoatendimento',
  'jukebox',
  'bar_soft',
  'bar_prep'
];
const CUSTOMER_FACING_VIEWS = ['pdv', 'autoatendimento', 'jukebox', 'telao_clipes'];
const TAB_VIEW_STORAGE_KEY = 'vortice_tab_view';
const LAST_THEME_STORAGE_KEY = 'vortice_last_theme';
const CLOSING_SHIFT_FLAG = 'vortice_closing_shift';

function isDaytimePeriod(date = new Date()) {
  const hour = date.getHours();
  return hour >= 6 && hour < 18;
}

function readLastTheme() {
  try {
    const saved = localStorage.getItem(LAST_THEME_STORAGE_KEY);
    return saved === 'day' || saved === 'night' ? saved : 'night';
  } catch {
    return 'night';
  }
}

function saveLastTheme(nextTheme) {
  try {
    localStorage.setItem(LAST_THEME_STORAGE_KEY, nextTheme);
  } catch {
    return;
  }
}

function isClosingShiftInThisTab() {
  try {
    return sessionStorage.getItem(CLOSING_SHIFT_FLAG) === '1';
  } catch {
    return false;
  }
}

function readPersistedTabView() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('view');
    if (fromUrl && PERSISTABLE_TERMINAL_VIEWS.includes(fromUrl)) {
      sessionStorage.setItem(TAB_VIEW_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    const fromSession = sessionStorage.getItem(TAB_VIEW_STORAGE_KEY);
    if (fromSession && PERSISTABLE_TERMINAL_VIEWS.includes(fromSession)) {
      return fromSession;
    }
    return null;
  } catch {
    return null;
  }
}

function writePersistedTabView(view) {
  try {
    const url = new URL(window.location.href);
    if (view && PERSISTABLE_TERMINAL_VIEWS.includes(view)) {
      sessionStorage.setItem(TAB_VIEW_STORAGE_KEY, view);
      url.searchParams.set('view', view);
    } else {
      sessionStorage.removeItem(TAB_VIEW_STORAGE_KEY);
      url.searchParams.delete('view');
    }
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    return;
  }
}

function AppContent({ chatPreview }) {
  useWorkspaceScrollGrab();
  const {
    user,
    loading,
    authError,
    isRetryingAuth,
    authTransition,
    retryAuth,
    clearAuthError,
    logout
  } = useAuth();
  const queryClient = useQueryClient();
  const setConnected = useConnectionStore((state) => state.setConnected);
  const setLastError = useConnectionStore((state) => state.setLastError);
  const totalUnreadChat = useChatStore((state) => state.totalUnread);
  const setOnlineUserIds = useChatStore((state) => state.setOnlineUserIds);
  const resetChatStore = useChatStore((state) => state.resetChatStore);

  const totalUnreadNotif = useNotificationStore((state) => state.totalUnread);
  const activeToast = useNotificationStore((state) => state.activeToast);
  const showToast = useNotificationStore((state) => state.showToast);
  const clearToast = useNotificationStore((state) => state.clearToast);
  const resetNotificationStore = useNotificationStore((state) => state.resetNotificationStore);

  const hasConnectedOnceRef = useRef(false);
  const lastUserIdRef = useRef(null);
  const appliedThemeUserRef = useRef(null);
  const soundEnabledRef = useRef(true);
  const activeViewRef = useRef(null);
  const pdvWindowRef = useRef(null);

  const [currentView, setCurrentView] = useState(() => readPersistedTabView());
  const [theme, setTheme] = useState(() => readLastTheme());
  const [isLoginDay, setIsLoginDay] = useState(() => isDaytimePeriod());
  const [previewWallpapers, setPreviewWallpapers] = useState(null);
  const [workspaceEntered, setWorkspaceEntered] = useState(false);
  const [showLoadingOverlay, setShowLoadingOverlay] = useState(false);

  const [isModeOpen, setIsModeOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [globalModal, setGlobalModal] = useState(null);
  const [devPingBanner, setDevPingBanner] = useState(null);

  const effectiveRole = useMemo(() => resolveEffectiveRole(user), [user]);
  const roleViews = useMemo(() => getAllowedViewsForUser(user), [user]);
  const allowedViews = roleViews;
  const fallbackView = useMemo(() => {
    const defaultView = getDefaultViewForUser(user);
    return defaultView;
  }, [user]);
  const isSystemTerminal = effectiveRole === 'SYSTEM';
  const isLockedTerminal = isLockedDirectTerminal(user);
  const canSwitchMode = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(effectiveRole);
  const canOpenSupport = !isSystemTerminal && effectiveRole !== 'NONE';
  const canReadOperational = ['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(effectiveRole);

  const handleSelectView = useCallback(async (nextView) => {
    if (nextView === 'pdv' && effectiveRole === 'DEVELOPER') {
      try {
        pdvWindowRef.current = await openPdvOnSecondaryMonitor({ previous: pdvWindowRef.current });
      } catch (error) {
        setDevPingBanner(error.message);
      }
      return;
    }
    setCurrentView(nextView);
    writePersistedTabView(nextView);
  }, [effectiveRole]);

  const [compactStaff, setCompactStaff] = useState(() => window.matchMedia('(max-width: 47.999rem)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 47.999rem)');
    const update = () => setCompactStaff(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const baseView = currentView && allowedViews.includes(currentView) ? currentView : fallbackView;
  const activeView = resolveStaffWorkspace(user, baseView, compactStaff);
  const canOpenMyRh = canAccessEmployeePortal(user) && !CUSTOMER_FACING_VIEWS.includes(activeView);
  const isCustomerDisplay = activeView === 'pdv';
  const isSilentCustomerScreen = CUSTOMER_FACING_VIEWS.includes(activeView);
  const tutorialMode = globalModal?.id === 'my-rh' ? 'staff_home' : activeView;
  const tutorialReady = Boolean(user) && workspaceEntered && !loading && authTransition === 'idle' && !isSystemTerminal && !isSilentCustomerScreen && !chatPreview;
  const activeTutorialCard = useCardTutorialTarget({ ready: tutorialReady, view: activeView, globalModal: globalModal?.id, notifications: isNotifOpen });
  const tutorials = useModuleTutorials({
    user, mode: tutorialMode, card: activeTutorialCard, ready: tutorialReady, cardReady: tutorialReady && !isModeOpen,
    autoReady: tutorialReady && (!globalModal || globalModal.id === 'my-rh') && !isModeOpen && !isNotifOpen
  });
  const replayTutorial = (key, previewRole) => tutorials.replay(key, selected => {
    setPreviewWallpapers(null);
    if (selected === 'staff_home' && activeView !== 'staff_home') {
      setGlobalModal({ id: 'my-rh', rect: null });
    } else {
      setGlobalModal(null);
      if (selected !== activeView && selected !== 'staff_home') handleSelectView(selected);
    }
  }, previewRole);

  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    if (!user || !isSystemTerminal) return;
    const handleKeyDown = (e) => {
      if (e.ctrlKey && e.shiftKey && String(e.key || '').toLowerCase() === 'l') {
        e.preventDefault();
        logout();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, isSystemTerminal, logout]);

  useEffect(() => {
    const syncPeriod = () => setIsLoginDay(isDaytimePeriod());
    const interval = setInterval(syncPeriod, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!loading) {
      setShowLoadingOverlay(false);
      return;
    }
    const timer = setTimeout(() => setShowLoadingOverlay(true), 300);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    const urls = [
      LOGIN_DAY_WALLPAPER,
      LOGIN_NIGHT_WALLPAPER,
      DEFAULT_DAY_WALLPAPER,
      DEFAULT_NIGHT_WALLPAPER
    ];
    urls.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  useEffect(() => {
    if (!user) {
      setWorkspaceEntered(false);
      return;
    }

    let frame1 = 0;
    let frame2 = 0;
    frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        setWorkspaceEntered(true);
      });
    });

    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, [user]);

  const { data: operationalSummary } = useOperational(
    user?.unitId,
    Boolean(user) && canReadOperational && !isCustomerDisplay
  );
  const { data: profileData, updatePreferences } = useProfile(Boolean(user) && !isSystemTerminal);
  useChatSummary(Boolean(user) && !isSilentCustomerScreen && !isSystemTerminal);
  useNotifications(Boolean(user) && !isSilentCustomerScreen && !isSystemTerminal);
  const health = useSystemHealth(socket, Boolean(user) && !isSilentCustomerScreen && !isSystemTerminal);

  useEffect(() => {
    soundEnabledRef.current = profileData?.preferences?.soundNotifications ?? true;
  }, [profileData?.preferences?.soundNotifications]);

  useEffect(() => {
    if (!user) {
      appliedThemeUserRef.current = null;
      setPreviewWallpapers(null);
      return;
    }
    if (profileData?.preferences?.preferredTheme && appliedThemeUserRef.current !== user.id) {
      appliedThemeUserRef.current = user.id;
      setTheme(profileData.preferences.preferredTheme);
      saveLastTheme(profileData.preferences.preferredTheme);
    }
  }, [user, profileData?.preferences?.preferredTheme]);

  useEffect(() => {
    if (!user) {
      lastUserIdRef.current = null;
      return;
    }

    if (lastUserIdRef.current !== user.id) {
      lastUserIdRef.current = user.id;
      const persisted = readPersistedTabView();
      if (persisted && allowedViews.includes(persisted)) {
        setCurrentView(persisted);
        writePersistedTabView(persisted);
      } else {
        setCurrentView(fallbackView);
        writePersistedTabView(fallbackView);
      }
      return;
    }

    if (!currentView || !allowedViews.includes(currentView)) {
      setCurrentView(fallbackView);
      writePersistedTabView(fallbackView);
    }
  }, [user, allowedViews, fallbackView, currentView]);

  useEffect(() => {
    if (!devPingBanner) return;
    const timer = setTimeout(() => setDevPingBanner(null), 4000);
    return () => clearTimeout(timer);
  }, [devPingBanner]);

  useEffect(() => {
    if (!activeToast) return;
    const timer = setTimeout(() => clearToast(), 6000);
    return () => clearTimeout(timer);
  }, [activeToast, clearToast]);

  const realtimeUserId = user?.id;
  const realtimeUnitId = user?.unitId;

  useEffect(() => {
    if (!realtimeUserId || !realtimeUnitId) {
      hasConnectedOnceRef.current = false;
      setConnected(false);
      resetChatStore();
      resetNotificationStore();
      setIsNotifOpen(false);
      setIsModeOpen(false);
      setGlobalModal(null);
      if (socket.connected) socket.disconnect();
      return;
    }

    const invalidateAllAfterReconnect = () => {
      queryClient.invalidateQueries({ queryKey: ['barQueue'] });
      queryClient.invalidateQueries({ queryKey: ['menuItems'] });
      queryClient.invalidateQueries({ queryKey: ['procurement-overview'] });
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['automaticPromotions'] });
      queryClient.invalidateQueries({ queryKey: ['team'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['client-detail'] });
      queryClient.invalidateQueries({ queryKey: ['recruitment'] });
      queryClient.invalidateQueries({ queryKey: ['marketing-site-config'] });
      queryClient.invalidateQueries({ queryKey: ['marketing-posts'] });
      queryClient.invalidateQueries({ queryKey: ['marketing-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['marketing-contacts'] });
      queryClient.invalidateQueries({ queryKey: ['dj-settings'] });
      queryClient.invalidateQueries({ queryKey: ['dj-tracks'] });
      queryClient.invalidateQueries({ queryKey: ['dj-playlists'] });
      queryClient.invalidateQueries({ queryKey: ['dj-conductor-state'] });
      queryClient.invalidateQueries({ queryKey: ['dj-suggestions'] });
      queryClient.invalidateQueries({ queryKey: ['jukebox-bootstrap'] });
      queryClient.invalidateQueries({ queryKey: ['lostFound'] });
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['chat-contacts'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['my-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['profile-me'] });
    };

    const handleConnect = () => {
      setConnected(true);
      if (hasConnectedOnceRef.current) {
        invalidateAllAfterReconnect();
        queryClient.invalidateQueries({ queryKey: ['chat-groups'] });
        queryClient.invalidateQueries({ queryKey: ['chat-group-messages'] });
      }
      hasConnectedOnceRef.current = true;
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleConnectError = (err) => {
      setConnected(false);
      setLastError(err?.message || 'CONNECTION_ERROR');
      if (err?.message === 'UNAUTHORIZED') {
        if (isClosingShiftInThisTab()) return;
        socket.disconnect();
        if (typeof logout === 'function') logout();
      }
    };

    const handleSessionRevoked = (payload) => {
      if (payload?.reason === 'SHIFT_CLOSED' && isClosingShiftInThisTab()) {
        return;
      }
      socket.disconnect();
      if (typeof logout === 'function') logout();
    };

    const invalidateCatalog = () => {
      queryClient.invalidateQueries({ queryKey: ['menuItems'] });
      queryClient.invalidateQueries({ queryKey: ['menuCategories'] });
      queryClient.invalidateQueries({ queryKey: ['barQueue'] });
    };

    const invalidateStock = () => {
      queryClient.invalidateQueries({ queryKey: ['procurement-overview'] });
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['menuItems'] });
    };

    const invalidateVouchers = () => {
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['automaticPromotions'] });
      queryClient.invalidateQueries({ queryKey: ['marketing-coupons'] });
    };

    const invalidateTeam = () => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      queryClient.invalidateQueries({ queryKey: ['chat-contacts'] });
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['profile-me'] });
    };

    const invalidateLostFound = () => {
      queryClient.invalidateQueries({ queryKey: ['lostFound'] });
    };

    const invalidateSupport = () => {
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['dev-overview'] });
    };

    const invalidateClients = () => {
      queryClient.invalidateQueries({ queryKey: ['guest-blocks'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['client-detail'] });
    };

    const invalidateRecruitment = () => {
      queryClient.invalidateQueries({ queryKey: ['recruitment'] });
    };

    const invalidateSiteContacts = () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-contacts'] });
    };

    const invalidateDjSettings = () => {
      queryClient.invalidateQueries({ queryKey: ['dj-settings'] });
    };

    const invalidateDjPlaylists = () => {
      queryClient.invalidateQueries({ queryKey: ['dj-playlists'] });
    };

    const handlePresenceUpdated = (payload) => {
      if (Array.isArray(payload?.onlineUserIds)) {
        setOnlineUserIds(payload.onlineUserIds);
      }
    };

    const handleChatMessage = (payload) => {
      const { conversationId, message } = payload || {};
      if (!conversationId || !message) return;

      queryClient.setQueryData(['chat-messages', conversationId], (old) => {
        if (!old) return old;
        const exists = (old.messages || []).some((m) => m.id === message.id);
        if (exists) return old;
        return { ...old, messages: [...(old.messages || []), message] };
      });

      const isSilentScreen = CUSTOMER_FACING_VIEWS.includes(activeViewRef.current);
      const currentOpenConvId = useChatStore.getState().activeConversationId;
      if (message.senderId !== realtimeUserId) {
        if (currentOpenConvId === conversationId) {
          api.patch(`/chat/conversations/${conversationId}/read`).catch(() => {});
        } else if (soundEnabledRef.current && !isSilentScreen) {
          playNotificationChime('chat');
        }
      }

      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    };

    const handleChatRead = () => {
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    };

    const handleNotificationNew = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (CUSTOMER_FACING_VIEWS.includes(activeViewRef.current)) return;

      const notif = payload?.notification;
      if (notif && (notif.severity === 'ACTION_REQUIRED' || notif.severity === 'RELEASE' || notif.severity === 'WARNING')) {
        showToast(notif);
        if (soundEnabledRef.current) {
          playNotificationChime('notification');
        }
      }
    };

    const handleNotificationUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };

    const handleApprovalResolved = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['my-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (payload?.approvalType === 'CASH_MOVEMENT_APPROVAL') {
        queryClient.invalidateQueries({ queryKey: ['close-shift-data', realtimeUnitId] });
      }

      window.dispatchEvent(new CustomEvent('vortice:approval-resolved', { detail: payload }));

      if (CUSTOMER_FACING_VIEWS.includes(activeViewRef.current)) return;

      const approved = payload?.decision === 'APPROVED';
      showToast({
        id: `approval-resolved-${payload?.approvalId || Date.now()}`,
        isResolutionFeedback: true,
        severity: approved ? 'INFO' : 'WARNING',
        title: approved ? 'Solicitação Aprovada' : 'Solicitação Recusada',
        body: `${payload?.decidedByName || 'Gestão'} ${approved ? 'aprovou' : 'recusou'}: ${payload?.title || 'solicitação'}.${payload?.decisionNote ? ` (${payload.decisionNote})` : ''}`
      });

      if (soundEnabledRef.current) {
        playNotificationChime('notification');
      }
    };

    const handleDevPing = (payload) => {
      if (CUSTOMER_FACING_VIEWS.includes(activeViewRef.current)) return;
      setDevPingBanner(`Ping Socket.IO recebido (${payload?.by || 'DEV'}) · ${payload?.roomSize || 1} terminal(is)`);
    };

    const unsubscribeOperational = subscribeOperationalRealtime({ socket, queryClient, unitId: realtimeUnitId });

    const handleChatGroupUpdated = ({ groupId } = {}) => {
      queryClient.invalidateQueries({ queryKey: ['chat-groups'] });
      if (groupId) queryClient.invalidateQueries({ queryKey: ['chat-group-messages', realtimeUserId, groupId] });
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('session_revoked', handleSessionRevoked);
    socket.on('catalog_updated', invalidateCatalog);
    socket.on('stock_updated', invalidateStock);
    socket.on('vouchers_updated', invalidateVouchers);
    socket.on('team_updated', invalidateTeam);
    socket.on('lost_found_updated', invalidateLostFound);
    socket.on('support_updated', invalidateSupport);
    socket.on('clients_updated', invalidateClients);
    socket.on('recruitment_updated', invalidateRecruitment);
    socket.on('site_contact_updated', invalidateSiteContacts);
    socket.on('dj_settings_updated', invalidateDjSettings);
    socket.on('dj_playlists_updated', invalidateDjPlaylists);
    socket.on('presence_updated', handlePresenceUpdated);
    socket.on('chat_message', handleChatMessage);
    socket.on('chat_group_updated', handleChatGroupUpdated);
    socket.on('chat_read', handleChatRead);
    socket.on('notification_new', handleNotificationNew);
    socket.on('notification_updated', handleNotificationUpdated);
    socket.on('approval_resolved', handleApprovalResolved);
    socket.on('dev_test_ping', handleDevPing);

    if (!socket.connected) {
      socket.connect();
    }

    return () => {
      unsubscribeOperational();
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('session_revoked', handleSessionRevoked);
      socket.off('catalog_updated', invalidateCatalog);
      socket.off('stock_updated', invalidateStock);
      socket.off('vouchers_updated', invalidateVouchers);
      socket.off('team_updated', invalidateTeam);
      socket.off('lost_found_updated', invalidateLostFound);
      socket.off('support_updated', invalidateSupport);
      socket.off('clients_updated', invalidateClients);
      socket.off('recruitment_updated', invalidateRecruitment);
      socket.off('site_contact_updated', invalidateSiteContacts);
      socket.off('dj_settings_updated', invalidateDjSettings);
      socket.off('dj_playlists_updated', invalidateDjPlaylists);
      socket.off('presence_updated', handlePresenceUpdated);
      socket.off('chat_message', handleChatMessage);
      socket.off('chat_group_updated', handleChatGroupUpdated);
      socket.off('chat_read', handleChatRead);
      socket.off('notification_new', handleNotificationNew);
      socket.off('notification_updated', handleNotificationUpdated);
      socket.off('approval_resolved', handleApprovalResolved);
      socket.off('dev_test_ping', handleDevPing);
      socket.disconnect();
      setConnected(false);
    };
  }, [
    realtimeUserId,
    realtimeUnitId,
    queryClient,
    logout,
    setConnected,
    setLastError,
    setOnlineUserIds,
    resetChatStore,
    resetNotificationStore,
    showToast
  ]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsModeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isModeOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setIsModeOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isModeOpen]);

  if (user && activeView === 'pdv') {
    return (
      <CustomerDisplay
        attendantName={user.name}
        unitName={profileData?.user?.unitName}
        onExitDisplay={isLockedTerminal ? undefined : () => handleSelectView(fallbackView)}
      />
    );
  }

  if (user && activeView === 'autoatendimento') {
    return (
      <SelfService
        unitId={user.unitId}
        onExitDisplay={isLockedTerminal ? undefined : () => handleSelectView(fallbackView)}
      />
    );
  }

  if (user && activeView === 'jukebox') {
    return (
      <Jukebox
        unitId={user.unitId}
        onExitDisplay={isLockedTerminal ? undefined : () => handleSelectView(fallbackView)}
      />
    );
  }

  if (user && activeView === 'telao_clipes') {
    return <DjTerminalPlaceholder onLogout={logout} onBack={isLockedTerminal ? undefined : () => handleSelectView(fallbackView)} />;
  }

  const isBarTerminal = Boolean(user) && (activeView === 'bar_soft' || activeView === 'bar_prep');
  const isWorkspaceVisible = workspaceEntered && authTransition !== 'exiting';

  const showWorkspaceBackdrop =
    !loading &&
    ((Boolean(user) && authTransition !== 'exiting') || authTransition === 'entering');

  const activeDayWallpaper =
    (previewWallpapers ? previewWallpapers.day : profileData?.preferences?.dayWallpaper) ||
    DEFAULT_DAY_WALLPAPER;

  const activeNightWallpaper =
    (previewWallpapers ? previewWallpapers.night : profileData?.preferences?.nightWallpaper) ||
    DEFAULT_NIGHT_WALLPAPER;

  const handleToggleTheme = () => {
    const nextTheme = theme === 'night' ? 'day' : 'night';
    setTheme(nextTheme);
    saveLastTheme(nextTheme);
    updatePreferences({ preferredTheme: nextTheme }).catch(() => {});
  };

  const handleOpenBugReport = (e) => {
    if (!canOpenSupport) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setIsNotifOpen(false);
    setGlobalModal({ id: 'bug', rect });
  };

  const handleOpenMyRh = (event) => {
    if (!canOpenMyRh) return;
    const rect = event?.currentTarget?.getBoundingClientRect?.() || null;
    setIsNotifOpen(false);
    setGlobalModal({ id: 'my-rh', rect });
  };

  const handleOpenChat = (e) => {
    const rect = e?.currentTarget?.getBoundingClientRect?.() || null;
    setIsNotifOpen(false);
    setGlobalModal({ id: 'chat', rect });
  };

  const handleOpenChatTab = (initialTab) => {
    setIsNotifOpen(false);
    setGlobalModal({ id: 'chat', rect: null, initialTab });
  };

  const handleOpenProfileFromChat = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setIsNotifOpen(false);
    setGlobalModal({ id: 'settings', rect, initialTab: 'profile', returnToChat: true });
  };

  const handleOpenSettings = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setIsNotifOpen(false);
    setGlobalModal({ id: 'settings', rect });
  };

  const handleOpenHistory = (e) => {
    if (!canReadOperational) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setIsNotifOpen(false);
    setGlobalModal({ id: 'history', rect });
  };

  const renderTransientBanner = () => {
    if (!authError) return null;
    const isNetworkIssue = authError.kind === 'network' || authError.kind === 'timeout';
    const BannerIcon = isNetworkIssue ? WifiOff : AlertTriangle;

    return (
      <div
        role="alert"
        className="fixed top-4 left-1/2 -translate-x-1/2 z-140 max-w-xl w-[calc(100vw-32px)] surface-solid border border-warning/50 rounded-2xl px-4 py-3 shadow-2xl flex items-center justify-between gap-3 pointer-events-auto animate-in fade-in slide-in-from-top-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-warning-soft text-warning flex items-center justify-center shrink-0">
            <BannerIcon size={18} />
          </div>
          <div className="flex flex-col min-w-0">
            <strong className="text-xs font-bold text-ink truncate">{authError.title}</strong>
            <span className="text-[11px] text-ink-muted line-clamp-2 mt-0.5">{authError.message}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={retryAuth}
            disabled={isRetryingAuth}
            className="h-8 px-3 rounded-xl bg-warning text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-60"
          >
            <RefreshCw size={13} className={isRetryingAuth ? 'animate-spin' : ''} />
            <span>Reconectar</span>
          </button>
          <button
            type="button"
            onClick={clearAuthError}
            aria-label="Dispensar aviso de conexão"
            className="w-8 h-8 rounded-xl bg-solid-panel flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  const getModeLabel = () => {
    if (activeView === 'dev') return 'Desenvolvedor';
    if (activeView === 'pdv') return 'PDV';
    if (activeView === 'pessoas') return 'Gestão de Pessoas';
    if (activeView === 'compras') return 'Compras e Estoque';
    if (activeView === 'marketing') return 'Marketing';
    if (activeView === 'dj') return 'Modo DJ';
    if (activeView === 'operacional') return 'Operacional';
    if (activeView === 'autoatendimento') return 'Totem Autoatendimento';
    if (activeView === 'jukebox') return 'Totem Jukebox';
    if (activeView === 'bar_soft') return 'Tablet Atendente';
    if (activeView === 'bar_prep') return 'Tablet Barman';
    if (activeView === 'telao_clipes') return 'Telão de Clipes';
    return 'Administração';
  };

  const MODE_ITEMS = getModeMenuItems(user);

  const terminalModes = MODE_ITEMS.filter((i) => i.group === 'terminals');
  const mainModes = MODE_ITEMS.filter((i) => i.group === 'main');
  const liveClientsCount = operationalSummary?.metrics?.activeCheckInsCount ?? 0;
  const showClientPresence = canReadOperational && !['dj', 'compras'].includes(activeView);

  const chatAriaLabel =
    totalUnreadChat > 0
      ? `Chat Interno (${totalUnreadChat} ${totalUnreadChat === 1 ? 'mensagem não lida' : 'mensagens não lidas'})`
      : 'Chat Interno';

  const notifAriaLabel =
    totalUnreadNotif > 0
      ? `Notificações (${totalUnreadNotif} ${totalUnreadNotif === 1 ? 'não lida' : 'não lidas'})`
      : 'Notificações';

  const shellMotionClass = isWorkspaceVisible
    ? 'opacity-100 duration-500'
    : authTransition === 'exiting'
      ? 'opacity-0 scale-[0.975] blur-[8px] duration-300'
      : 'opacity-0 scale-[0.975] blur-[6px] duration-500';

  const isAuthErrorNetwork = authError?.kind === 'network' || authError?.kind === 'timeout';
  const isAuthErrorForbidden = authError?.kind === 'forbidden';
  const AuthErrorIcon = isAuthErrorForbidden ? ShieldAlert : isAuthErrorNetwork ? WifiOff : AlertTriangle;

  return (
    <div
      className="w-full h-screen overflow-hidden relative bg-[#0e1929]"
      data-theme={user ? theme : 'night'}
    >
      <div className="fixed inset-0 z-0 overflow-hidden bg-[#0e1929] pointer-events-none">
        <div
          className={`absolute -inset-3 bg-cover bg-center bg-no-repeat transition-all duration-700 ease-out motion-reduce:transition-none ${
            !showWorkspaceBackdrop && isLoginDay ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
          }`}
          style={{ backgroundImage: `url("${LOGIN_DAY_WALLPAPER}")` }}
        />
        <div
          className={`absolute -inset-3 bg-cover bg-center bg-no-repeat transition-all duration-700 ease-out motion-reduce:transition-none ${
            !showWorkspaceBackdrop && !isLoginDay ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
          }`}
          style={{ backgroundImage: `url("${LOGIN_NIGHT_WALLPAPER}")` }}
        />
        <div
          className={`absolute -inset-3 bg-cover bg-center bg-no-repeat transition-all duration-700 ease-out motion-reduce:transition-none ${
            showWorkspaceBackdrop && theme !== 'night' ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
          }`}
          style={{
            backgroundImage: `linear-gradient(180deg, rgba(11, 40, 74, 0.16) 0%, rgba(11, 40, 74, 0.04) 48%, rgba(12, 29, 14, 0.24) 100%), url("${activeDayWallpaper}")`
          }}
        />
        <div
          className={`absolute -inset-3 bg-cover bg-center bg-no-repeat transition-all duration-700 ease-out motion-reduce:transition-none ${
            showWorkspaceBackdrop && theme === 'night' ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
          }`}
          style={{
            backgroundImage: `linear-gradient(180deg, rgba(5, 9, 20, 0.34) 0%, rgba(6, 12, 28, 0.16) 52%, rgba(4, 7, 16, 0.42) 100%), url("${activeNightWallpaper}")`
          }}
        />
      </div>

      {loading ? (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-between px-6 pt-6 pb-2">
          <div className="h-4 shrink-0" aria-hidden="true" />
          <div
            className={`surface-glass rounded-3xl px-8 py-6 flex items-center gap-3.5 text-white shadow-2xl my-auto transition-all duration-300 motion-reduce:transition-none ${
              showLoadingOverlay ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
            }`}
          >
            <Loader2 size={20} className="animate-spin text-accent shrink-0" />
            <span className="text-sm font-bold tracking-tight">Verificando sessão...</span>
          </div>
          <CopyrightFooter
            tone="over-media"
            className={`shrink-0 pt-2 transition-opacity duration-300 motion-reduce:transition-none ${
              showLoadingOverlay ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>
      ) : !user && authError ? (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-between px-6 pt-6 pb-2">
          <div className="h-4 shrink-0" aria-hidden="true" />
          <div className="surface-glass w-full max-w-md rounded-4xl p-8 flex flex-col items-center text-center gap-4 text-white shadow-2xl my-auto animate-in fade-in zoom-in-95 duration-300">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${isAuthErrorForbidden ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'}`}>
              <AuthErrorIcon size={28} strokeWidth={2.2} />
            </div>
            <div className="flex flex-col gap-1.5">
              <h1 className="text-xl font-black tracking-tight">{authError.title}</h1>
              <p className="text-sm opacity-75 leading-relaxed">{authError.message}</p>
            </div>
            <div className="flex flex-col gap-2.5 w-full mt-2">
              <button
                type="button"
                onClick={retryAuth}
                disabled={isRetryingAuth}
                className="btn-primary w-full h-12! rounded-2xl! text-sm! font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isRetryingAuth ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Tentando reconectar...
                  </>
                ) : (
                  <>
                    <RefreshCw size={16} /> Tentar novamente
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={clearAuthError}
                disabled={isRetryingAuth}
                className="btn-secondary w-full h-11 rounded-2xl text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Ir para o Login
              </button>
            </div>
          </div>
          <CopyrightFooter tone="over-media" className="shrink-0 pt-2" />
        </div>
      ) : !user ? (
        <Login isExiting={authTransition === 'entering'} />
      ) : isBarTerminal ? (
        <>
          <div
            className={`relative z-10 w-full h-full transition-all ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isWorkspaceVisible
                ? 'opacity-100 duration-500'
                : 'opacity-0 scale-[0.985] blur-[6px] duration-300'
            }`}
          >
            <BarQueue
              station={activeView === 'bar_prep' ? 'PREP' : 'SOFT'}
              unitId={user.unitId}
              socket={socket}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              onExitDisplay={isLockedTerminal ? undefined : () => handleSelectView(fallbackView)}
              onOpenChat={handleOpenChat}
              onOpenMyRh={canOpenMyRh ? handleOpenMyRh : undefined}
              onOpenSettings={handleOpenSettings}
              onOpenBugReport={canOpenSupport ? handleOpenBugReport : undefined}
              unreadChatCount={totalUnreadChat}
            />
          </div>
          {renderTransientBanner()}
          {globalModal?.id === 'bug' && canOpenSupport && (
            <BugModal originRect={globalModal.rect} onClose={() => setGlobalModal(null)} />
          )}
          {globalModal?.id === 'chat' && (
            <ChatModal originRect={globalModal.rect} onClose={() => setGlobalModal(null)} previewGroups={chatPreview} inviteId={globalModal.inviteId} initialTab={globalModal.initialTab} onOpenMyRh={canOpenMyRh ? handleOpenMyRh : undefined} onOpenProfile={handleOpenProfileFromChat} />
          )}
          {globalModal?.id === 'my-rh' && canOpenMyRh && (
            <EmployeePortalModal key={user.id} originRect={globalModal.rect} onClose={() => setGlobalModal(null)} onChat={handleOpenChat} onChatTab={handleOpenChatTab} />
          )}
          {globalModal?.id === 'settings' && (
            <SettingsModal
              tutorials={tutorials}
              onReplayTutorial={replayTutorial}
              initialTab={globalModal.initialTab}
              allowPrinter={activeView !== 'staff_home'}
              originRect={globalModal.rect}
              onClose={() => {
                setPreviewWallpapers(null);
                setGlobalModal(globalModal.returnToChat ? { id: 'chat', rect: globalModal.rect, initialTab: 'settings' } : null);
              }}
              currentTheme={theme}
              onThemeChange={(nextTheme) => {
                setTheme(nextTheme);
                saveLastTheme(nextTheme);
              }}
              onPreviewWallpapers={setPreviewWallpapers}
            />
          )}
        </>
      ) : (
        <>
          <div
            className={`workspace-frame absolute inset-0 z-10 flex flex-col justify-between pointer-events-none px-4 pt-4 pb-7 md:px-6 md:pt-6 md:pb-8 transition-all ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${shellMotionClass}`}
          >
            <header className="workspace-header relative flex items-center justify-between pointer-events-none shrink-0 px-1 md:px-2 gap-2">
              <div className="flex items-center gap-2 shrink-0">
                <div className="workspace-control-pill relative z-110 pointer-events-auto hidden md:flex surface-glass rounded-full items-center">
                  <span className="workspace-theme-label text-[13px] font-bold">{theme === 'night' ? 'Noite' : 'Dia'}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={theme === 'night'}
                    aria-label="Alternar tema Dia e Noite"
                    onClick={handleToggleTheme}
                    className={`w-12.5 h-7 shrink-0 rounded-full p-0.5 transition-colors border cursor-pointer flex items-center ${
                      theme === 'night' ? 'bg-accent border-white/20' : 'bg-white/30 border-white/40'
                    }`}
                  >
                    <div
                      className={`w-5.5 h-5.5 bg-white rounded-full flex items-center justify-center text-black shadow-md transition-transform ${
                        theme === 'night' ? 'translate-x-5.5' : 'translate-x-0'
                      }`}
                    >
                      {theme === 'night' ? (
                        <Moon size={12} strokeWidth={2.5} aria-hidden="true" />
                      ) : (
                        <Sun size={12} strokeWidth={2.5} aria-hidden="true" />
                      )}
                    </div>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleOpenSettings}
                  className="relative z-30 pointer-events-auto w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center surface-glass transition-transform active:scale-95 cursor-pointer hover:bg-white/10"
                  title="Configurações Pessoais"
                  data-tutorial-zone="shell-profile" aria-label="Configurações Pessoais"
                >
                  <Settings size={18} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>

              <div className="relative z-30 pointer-events-auto flex items-center justify-center flex-1 min-w-0 px-2">
                <UserShiftMenu terminal={activeView === 'staff_home'} />
              </div>

              <nav className="workspace-header-right flex items-center gap-2 shrink-0">
                {canSwitchMode && MODE_ITEMS.length > 1 && (
                  <div className="relative z-30 pointer-events-auto hidden md:block" ref={dropdownRef}>
                    <button
                      type="button"
                      onClick={() => setIsModeOpen(!isModeOpen)}
                      data-tutorial-zone="shell-mode" aria-label={`Modo: ${getModeLabel()}`}
                      aria-expanded={isModeOpen}
                      title={getModeLabel()}
                      className="workspace-control-pill surface-glass rounded-full flex items-center font-bold text-sm transition-all cursor-pointer active:scale-95"
                    >
                      <span>Modo</span>
                      <ChevronDown
                        size={14}
                        aria-hidden="true"
                        className={`transition-transform duration-200 ${isModeOpen ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {isModeOpen && (
                      <div className="absolute top-14 right-0 w-60 surface-glass rounded-2xl flex flex-col p-2 animate-in fade-in zoom-in-95 duration-200 shadow-2xl origin-top-right">
                        {terminalModes.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              handleSelectView(item.id);
                              setIsModeOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                              activeView === item.id
                                ? 'bg-accent text-white'
                                : 'opacity-70 hover:bg-white/10 hover:opacity-100'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                        {terminalModes.length > 0 && mainModes.length > 0 && (
                          <div className="h-px bg-white/10 my-1 mx-2" />
                        )}
                        {mainModes.map((item) => (
                          item.pending ? (
                            <button key={item.id} type="button" disabled className="flex w-full items-center justify-between gap-2 rounded-xl px-4 py-3 text-left text-sm font-bold opacity-60">
                              <span>{item.label}</span>
                              <span className="shrink-0 text-[11px] font-semibold">Em breve</span>
                            </button>
                          ) : (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              handleSelectView(item.id);
                              setIsModeOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                              activeView === item.id
                                ? 'bg-accent text-white'
                                : 'opacity-70 hover:bg-white/10 hover:opacity-100'
                            }`}
                          >
                            {item.label}
                          </button>
                        )))}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsNotifOpen((prev) => !prev)}
                  className="relative z-110 pointer-events-auto w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center surface-glass transition-transform active:scale-95 cursor-pointer hover:bg-white/10"
                  title="Notificações"
                  data-tutorial-zone="shell-notifications" aria-label={notifAriaLabel}
                  aria-expanded={isNotifOpen} aria-controls={isNotifOpen ? "workspace-notifications" : undefined}
                >
                  <Bell size={18} strokeWidth={2.2} aria-hidden="true" />
                  {totalUnreadNotif > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,199,89,0.7)]"
                    />
                  )}
                </button>
              </nav>
            </header>

            <main className="workspace-main flex-1 w-full flex items-center justify-center pointer-events-none py-4 md:py-6 min-h-0 overflow-hidden">
              <WorkspaceNavigation.Provider value={{
                onChat: globalModal ? undefined : handleOpenChat,
                chatLabel: chatAriaLabel, unread: totalUnreadChat, liveClientsCount,
                terminalModes: effectiveRole==='DEVELOPER' ? terminalModes : [],
                onSelectTerminal: effectiveRole==='DEVELOPER' ? handleSelectView : undefined,
                onOpenHistory: showClientPresence && !globalModal ? handleOpenHistory : undefined
              }}>
              {activeView === 'staff_home' ? (
                <div className="workspace-staff-home w-full max-w-xl px-2 grid grid-cols-2 gap-3 md:gap-5 pointer-events-auto">
                  <button type="button" className="surface-glass-card rounded-3xl min-h-36 cursor-pointer flex flex-col items-center justify-center gap-3 p-4" onClick={handleOpenChat}>
                    <MessageCircle size={31} aria-hidden="true" />
                    <strong>Conversas</strong><span className="text-xs opacity-75 text-center">Chat e grupos</span>
                  </button>
                  <button type="button" data-tutorial-zone="staff-rh" className="surface-glass-card rounded-3xl min-h-36 cursor-pointer flex flex-col items-center justify-center gap-3 p-4" onClick={handleOpenMyRh}>
                    <BriefcaseBusiness size={31} aria-hidden="true"/>
                    <strong>Meu RH</strong><span className="text-xs opacity-75 text-center">Ponto, escala e solicitações</span>
                  </button>
                </div>
              ) : activeView === 'dj' ? (
                <DjMode unitId={user.unitId} />
              ) : activeView === 'marketing' ? (
                <Marketing unitId={user.unitId} />
              ) : activeView === 'pessoas' ? (
                <People unitId={user.unitId} />
              ) : activeView === 'compras' ? (
                <Procurement unitId={user.unitId} />
              ) : activeView === 'dev' ? (
                <Developer key={String(user.id)+':'+String(user.unitId)} unitId={user.unitId}/>
              ) : activeView === 'operacional' ? (
                <Operational unitId={user.unitId} />
              ) : (
                <Dashboard unitId={user.unitId} currentView={activeView} />
              )}
              </WorkspaceNavigation.Provider>
            </main>

            <footer data-tutorial-zone="shell-communication" className="workspace-footer relative flex min-h-11 items-center justify-between pointer-events-none shrink-0 px-2">
              <div className="relative z-110 pointer-events-auto flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenChat}
                  className="w-11 h-11 rounded-full flex items-center justify-center surface-glass relative transition-transform active:scale-95 cursor-pointer hover:bg-white/10"
                  title="Chat Interno"
                  aria-label={chatAriaLabel}
                >
                  <MessageCircle size={18} aria-hidden="true" />
                  {totalUnreadChat > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-accent text-white text-[10px] font-black flex items-center justify-center tabular-nums shadow-md"
                    >
                      {totalUnreadChat > 99 ? '99+' : totalUnreadChat}
                    </span>
                  )}
                </button>
                {canOpenMyRh && (
                  <button type="button" onClick={handleOpenMyRh} className="hidden md:flex w-11 h-11 rounded-full items-center justify-center surface-glass cursor-pointer active:scale-95" title="Meu RH" aria-label="Meu RH">
                    <BriefcaseBusiness size={18} aria-hidden="true" />
                  </button>
                )}
              </div>

              {showClientPresence && (
                <div className="workspace-client-presence absolute left-1/2 -translate-x-1/2 z-110 pointer-events-auto">
                  <button
                    type="button"
                    onClick={handleOpenHistory}
                    className="surface-glass h-11 px-6 rounded-full flex items-center gap-2.5 cursor-pointer hover:bg-white/10 transition-colors active:scale-95"
                    title="Clientes Presentes · Clique para ver histórico"
                    aria-label={`Clientes presentes: ${liveClientsCount}. Ver histórico`}
                  >
                    <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,199,89,0.7)]" />
                    <UsersRound className="workspace-mobile-icon" size={15} aria-hidden="true" />
                    <span aria-hidden="true" className="font-bold text-[15px] tabular">{liveClientsCount}</span>
                  </button>
                </div>
              )}

              {activeView !== 'staff_home' && <div className="workspace-desktop-footer relative z-30 pointer-events-auto shrink-0">
                <FooterSystemStatus
                  health={health}
                  canOpenSupport={canOpenSupport}
                  onOpenBugReport={handleOpenBugReport}
                />
              </div>}
              {canOpenSupport && (
                <button type="button" className="workspace-bug-trigger surface-glass" onClick={handleOpenBugReport}
                  aria-label="Reportar problema" title="Reportar problema"><Bug size={19} aria-hidden="true" /></button>
              )}
            </footer>
          </div>

          <CopyrightFooter
            tone="over-media"
            className={`workspace-copyright absolute bottom-1.5 inset-x-0 z-10 px-4 md:px-6 transition-opacity duration-500 motion-reduce:transition-none ${
              isWorkspaceVisible ? 'opacity-100' : 'opacity-0'
            } block`}
          />

          {renderTransientBanner()}

          {activeToast && (
            <div
              onClick={() => {
                const isResolution = Boolean(activeToast.isResolutionFeedback);
                clearToast();
                if (!isResolution) setIsNotifOpen(true);
              }}
              className="fixed top-20 left-1/2 -translate-x-1/2 z-130 max-w-md w-[calc(100vw-32px)] surface-solid border border-accent/40 rounded-2xl px-4 py-3 shadow-2xl flex items-start justify-between gap-3 cursor-pointer pointer-events-auto animate-in fade-in slide-in-from-top-3"
            >
              <div className="flex flex-col min-w-0">
                <strong className="text-xs font-bold text-ink truncate">{activeToast.title}</strong>
                <span className="text-[11px] text-ink-muted line-clamp-2 mt-0.5">{activeToast.body}</span>
                {activeToast.isApprovalRequest && (
                  <span className="text-[10px] font-bold text-accent mt-1">
                    Clique para aprovar ou recusar
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  clearToast();
                }}
                aria-label="Fechar aviso"
                className="w-6 h-6 rounded-full bg-solid-panel flex items-center justify-center text-ink-muted hover:text-ink shrink-0 cursor-pointer"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          )}

          {devPingBanner && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2 z-130 px-5 py-2.5 rounded-full bg-accent text-white text-xs font-bold shadow-2xl animate-in fade-in slide-in-from-top-3 pointer-events-auto">
              {devPingBanner}
            </div>
          )}

          <NotificationPopover isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)}
            onOpenGroupInvite={(event, inviteId) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setIsNotifOpen(false);
              setGlobalModal({ id: 'chat', rect, inviteId });
            }} />

          {globalModal?.id === 'bug' && canOpenSupport && (
            <BugModal originRect={globalModal.rect} onClose={() => setGlobalModal(null)} />
          )}
          {globalModal?.id === 'chat' && (
            <ChatModal originRect={globalModal.rect} onClose={() => setGlobalModal(null)} previewGroups={chatPreview} inviteId={globalModal.inviteId} initialTab={globalModal.initialTab} onOpenMyRh={canOpenMyRh ? handleOpenMyRh : undefined} onOpenProfile={handleOpenProfileFromChat} />
          )}
          {globalModal?.id === 'my-rh' && canOpenMyRh && (
            <EmployeePortalModal key={user.id} originRect={globalModal.rect} onClose={() => setGlobalModal(null)} onChat={handleOpenChat} onChatTab={handleOpenChatTab} />
          )}
          {globalModal?.id === 'history' && canReadOperational && (
            <HistoryModal
              isOverlay={true}
              onClose={() => setGlobalModal(null)}
            />
          )}
          {globalModal?.id === 'settings' && (
            <SettingsModal
              tutorials={tutorials}
              onReplayTutorial={replayTutorial}
              initialTab={globalModal.initialTab}
              allowPrinter={activeView !== 'staff_home'}
              originRect={globalModal.rect}
              onClose={() => {
                setPreviewWallpapers(null);
                setGlobalModal(globalModal.returnToChat ? { id: 'chat', rect: globalModal.rect, initialTab: 'settings' } : null);
              }}
              workspaceModes={canSwitchMode && MODE_ITEMS.length > 1 ? MODE_ITEMS : undefined}
              activeWorkspaceMode={activeView}
              onSelectWorkspaceMode={(mode) => {
                handleSelectView(mode);
                setGlobalModal(null);
              }}
              currentTheme={theme}
              onThemeChange={(nextTheme) => {
                setTheme(nextTheme);
                saveLastTheme(nextTheme);
              }}
              onPreviewWallpapers={setPreviewWallpapers}
            />
          )}
        </>
      )}
      {tutorials.dialog && <TutorialDialog key={tutorials.dialog.account + ':' + tutorials.dialog.mode + ':' + tutorials.dialog.manual}
        mode={tutorials.dialog.mode} role={tutorials.dialog.previewRole || effectiveRole} preview={tutorials.dialog.preview} manual={tutorials.dialog.manual} onFinish={tutorials.finish} />}
    </div>
  );
}

export default function App({ chatPreview } = {}) {
  return (
    <AuthProvider>
      <AppContent chatPreview={import.meta.env.DEV ? chatPreview : undefined} />
    </AuthProvider>
  );
}
