import { staffDirectoryDisplay } from '../../utils/staffDirectoryDisplay';
import { useState, useEffect, useId, useLayoutEffect, useRef } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  X,
  Palette,
  User,
  Shield,
  Sun,
  Moon,
  Upload,
  RotateCcw,
  Check,
  CheckCircle2,
  AlertTriangle,
  Camera,
  Loader2,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  CreditCard,
  Building2,
  Briefcase,
  Clock,
  Layers,
  Printer, BookOpen
} from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { PrinterContent } from '../common/PrinterContent';
import { TutorialSettings } from '../tutorials/TutorialSettings';
import { ProfileContactFields, ProfileChatFields, ProfileRegistrationCard, SiteRegistrationCard } from './ProfilePersonalFields';
import {
  useProfile,
  DEFAULT_DAY_WALLPAPER,
  DEFAULT_NIGHT_WALLPAPER,
  DAY_WALLPAPER_PRESETS,
  NIGHT_WALLPAPER_PRESETS,
  compressImageFile,
  playNotificationChime
} from './useProfile';

const ROLE_LABELS = {
  ATTENDANT: 'Atendente Soft',
  BARMAN: 'Barman',
  RECEPTION: 'Recepção / Caixa',
  SUPERVISOR: 'Supervisor',
  ADMIN: 'Gerência / Admin',
  DEVELOPER: 'Desenvolvedor'
};

function useDragScroll() {
  const ref = useRef(null);
  const drag = useRef({ isDown: false, dragged: false, startY: 0, scrollTop: 0 });

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, textarea, select, label')) return;
    const el = ref.current;
    if (!el || el.scrollHeight <= el.clientHeight) return;
    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = el.scrollTop;
  };

  const onPointerMove = (e) => {
    if (!drag.current.isDown || !ref.current) return;
    const delta = e.clientY - drag.current.startY;
    if (!drag.current.dragged && Math.abs(delta) > 5) {
      drag.current.dragged = true;
      ref.current.style.cursor = 'grabbing';
      if (e.currentTarget.setPointerCapture) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
    if (drag.current.dragged) {
      e.preventDefault();
      ref.current.scrollTop = drag.current.scrollTop - delta * 1.5;
    }
  };

  const onPointerUp = (e) => {
    if (!drag.current.isDown) return;
    drag.current.isDown = false;
    if (ref.current) ref.current.style.cursor = 'grab';
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onClickCapture = (e) => {
    if (drag.current.dragged) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.dragged = false;
    }
  };

  return {
    ref,
    dragProps: {
      'data-scroll-grab': 'legacy',
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onClickCapture
    }
  };
}

export function SettingsModal({
  originRect,
  onClose,
  currentTheme,
  onThemeChange,
  onPreviewWallpapers,
  workspaceModes,
  activeWorkspaceMode,
  onSelectWorkspaceMode,
  allowPrinter = true,
  tutorials,
  onReplayTutorial,
  profileState,
  initialTab = 'appearance'
}) {
  const [modeOpen, setModeOpen] = useState(false);
  const modeMenuRef = useRef(null);
  const modeButtonRef = useRef(null);
  const modeList = useDragScroll();

  useLayoutEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape' || !modeList.ref.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setModeOpen(false);
      modeButtonRef.current?.focus();
    };
    const closeOutside = (event) => {
      if (modeList.ref.current && !modeMenuRef.current?.contains(event.target)) setModeOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape, true);
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      window.removeEventListener('keydown', closeOnEscape, true);
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [modeList.ref]);

  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, { isOverlay: true, verticalInset: 0, fluid: true });
  const liveProfile = useProfile(!profileState);
  const {
    data,
    isLoading,
    isError,
    updateProfile,
    isSavingProfile,
    updatePreferences,
    isSavingPreferences,
    changePassword,
    isChangingPassword
  } = profileState || liveProfile;

  const [activeTab, setActiveTab] = useState(initialTab);
  const hasFormAction = activeTab === 'profile' || activeTab === 'security';

  useEffect(() => {
    if (activeTab !== 'printer') return;
    const desktop = window.matchMedia('(min-width: 48rem)');
    const restoreAppearance = () => { if (desktop.matches) setActiveTab('appearance'); };
    desktop.addEventListener('change', restoreAppearance);
    restoreAppearance();
    return () => desktop.removeEventListener('change', restoreAppearance);
  }, [activeTab]);
  const wallpaperMode = currentTheme === 'day' ? 'day' : 'night';

  const [prefForm, setPrefForm] = useState({
    dayWallpaper: null,
    nightWallpaper: null,
    soundNotifications: true
  });

  const [profileForm, setProfileForm] = useState({
    nickname: '',
    chatBio: '',
    chatBubbleColor: 'jade',
    chatInstagram: '',
    chatX: '',
    personalEmail: '',
    contactAddress: '',
    whatsapp: '',
    emergencyName: '',
    emergencyPhone: '',
    avatarBase64: null
  });

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false
  });

  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  const wallpaperInputRef = useRef(null);
  const wallpaperSaving = useRef(false);
  const avatarInputRef = useRef(null);
  const scrollArea = useDragScroll();
  const formId = useId();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!data) return;
    setPrefForm({
      dayWallpaper: data.preferences?.dayWallpaper || null,
      nightWallpaper: data.preferences?.nightWallpaper || null,
      soundNotifications: data.preferences?.soundNotifications ?? true
    });
    setProfileForm({
      nickname: data.profile?.nickname || '',
      chatBio: data.profile?.chatBio || '',
      chatBubbleColor: data.profile?.chatBubbleColor || 'jade',
      chatInstagram: data.profile?.chatInstagram || '',
      chatX: data.profile?.chatX || '',
      personalEmail: data.personal?.personalEmail || '',
      contactAddress: data.personal?.contactAddress || '',
      whatsapp: data.profile?.whatsapp || '',
      emergencyName: data.profile?.emergencyName || '',
      emergencyPhone: data.profile?.emergencyPhone || '',
      avatarBase64: data.profile?.avatarBase64 || null
    });
  }, [data]);

  useEffect(() => {
    return () => {
      if (onPreviewWallpapers) onPreviewWallpapers(null);
    };
  }, [onPreviewWallpapers]);

  const showNotice = (type, text) => {
    setFeedback({ type, text });
    if (type === 'success') {
      setTimeout(() => {
        setFeedback((prev) => (prev.text === text ? { type: '', text: '' } : prev));
      }, 4000);
    }
  };

  const selectWallpaperMode = async (mode) => {
    if (mode === wallpaperMode || wallpaperSaving.current || isSavingPreferences || isProcessingImage) return;
    wallpaperSaving.current = true;
    setFeedback({ type: '', text: '' });
    onThemeChange?.(mode);
    try {
      await updatePreferences({ preferredTheme: mode });
    } catch (err) {
      onThemeChange?.(wallpaperMode);
      showNotice('error', err.response?.data?.error || 'Não foi possível salvar o tema.');
    } finally {
      wallpaperSaving.current = false;
    }
  };

  const saveWallpapers = async (patch, successMessage) => {
    if (wallpaperSaving.current || isSavingPreferences) return;
    wallpaperSaving.current = true;
    const previous = { dayWallpaper: prefForm.dayWallpaper, nightWallpaper: prefForm.nightWallpaper };
    const next = { ...previous, ...patch };
    setFeedback({ type: '', text: '' });
    setPrefForm((prev) => ({ ...prev, ...next }));
    onPreviewWallpapers?.({ day: next.dayWallpaper, night: next.nightWallpaper });
    try {
      await updatePreferences(patch);
      showNotice('success', successMessage);
    } catch (err) {
      setPrefForm((prev) => ({ ...prev, ...previous }));
      showNotice('error', err.response?.data?.error || 'Não foi possível salvar o papel de parede.');
    } finally {
      onPreviewWallpapers?.(null);
      wallpaperSaving.current = false;
    }
  };

  const applyWallpaperChange = (mode, url) =>
    saveWallpapers({ [mode === 'day' ? 'dayWallpaper' : 'nightWallpaper']: url }, 'Papel de parede aplicado.');

  const handleWallpaperUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessingImage(true);
    setFeedback({ type: '', text: '' });
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1920,
        maxHeight: 1080,
        quality: 0.82
      });
      await applyWallpaperChange(wallpaperMode, compressed);
    } catch (err) {
      showNotice('error', err.message || 'Erro ao processar imagem.');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessingImage(true);
    setFeedback({ type: '', text: '' });
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 420,
        maxHeight: 420,
        quality: 0.85
      });
      setProfileForm((prev) => ({ ...prev, avatarBase64: compressed }));
    } catch (err) {
      showNotice('error', err.message || 'Erro ao processar foto.');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleResetWallpapers = () =>
    saveWallpapers({ dayWallpaper: null, nightWallpaper: null }, 'Papéis de parede restaurados.');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      if (!data) throw new Error('Perfil indisponível.');
      const { personalEmail, contactAddress, ...existingFields } = profileForm;
      const personalPatch = data.personal ? {
        ...(personalEmail !== data.personal.personalEmail ? { personalEmail } : {}),
        ...(contactAddress !== data.personal.contactAddress ? { contactAddress } : {})
      } : {};
      const changed = Object.fromEntries(Object.entries(existingFields).filter(([key,value]) => value !== (data.profile?.[key] ?? (key === 'avatarBase64' ? null : ''))));
      await updateProfile({ ...changed, ...personalPatch });
      showNotice('success', 'Dados pessoais atualizados com sucesso.');
    } catch (err) {
      showNotice('error', err.response?.data?.error || 'Erro ao atualizar dados pessoais.');
    }
  };

  const handleToggleSound = async () => {
    const nextVal = !prefForm.soundNotifications;
    setPrefForm((prev) => ({ ...prev, soundNotifications: nextVal }));
    if (nextVal) playNotificationChime('notification');
    try {
      await updatePreferences({ soundNotifications: nextVal });
      showNotice('success', nextVal ? 'Alertas sonoros ativados.' : 'Alertas sonoros silenciados.');
    } catch (err) {
      showNotice('error', err.response?.data?.error || 'Erro ao salvar preferência de som.');
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      await changePassword(passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showNotice('success', 'Senha de acesso alterada com sucesso.');
    } catch (err) {
      showNotice('error', err.response?.data?.error || 'Erro ao alterar senha.');
    }
  };

  const selectTab = (tab) => {
    setActiveTab(tab);
    setFeedback({ type: '', text: '' });
    if (scrollArea.ref.current) scrollArea.ref.current.scrollTop = 0;
  };

  const tabs = [
    { id: 'appearance', label: 'Aparência', icon: Palette },
    { id: 'profile', label: 'Perfil', icon: User },
    { id: 'security', label: 'Segurança', icon: Shield },
    ...(tutorials && onReplayTutorial ? [{ id: 'tutorials', label: 'Tutoriais', icon: BookOpen }] : []),
    { id: 'printer', label: 'Impressão', icon: Printer, mobileOnly: true }
  ];

  const renderNavigation = (desktop) => (
    <nav className={desktop
        ? "workspace-settings-navigation workspace-settings-desktop-nav workspace-quicknav surface-glass-card"
        : "workspace-settings-tabs workspace-settings-navigation workspace-settings-inline-nav"} aria-label="Configurações da conta" data-tutorials={Boolean(tutorials)}>
      <LayoutGroup id={formId + (desktop ? "-desktop" : "-inline")}>
        {tabs.filter((tab) => (allowPrinter || tab.id !== 'printer') && (!desktop || !tab.mobileOnly)).map(({ id, label, icon: Icon, mobileOnly }) => (
          <button key={id} type="button" className={mobileOnly ? "workspace-settings-print" : undefined} title={label} aria-label={label} aria-pressed={activeTab === id} onClick={() => selectTab(id)}>
            {activeTab === id && (
              <motion.span className="workspace-nav-lens" aria-hidden="true"
                layoutId={reduceMotion ? undefined : 'active-lens'}
                transition={{ layout: { type: 'spring', stiffness: 430, damping: 34, mass: .72 } }}>
                <span />
              </motion.span>
            )}
            <Icon size={desktop ? 19 : 16} aria-hidden="true" /> {!desktop && <span className="settings-nav-label">{label}</span>}
          </button>
        ))}
      </LayoutGroup>
    </nav>
  );

  const activePresets = wallpaperMode === 'day' ? DAY_WALLPAPER_PRESETS : NIGHT_WALLPAPER_PRESETS;
  const activeWallpaperUrl =
    wallpaperMode === 'day'
      ? (prefForm.dayWallpaper || DEFAULT_DAY_WALLPAPER)
      : (prefForm.nightWallpaper || DEFAULT_NIGHT_WALLPAPER);

  const isCustomUploaded =
    Boolean(wallpaperMode === 'day' ? prefForm.dayWallpaper : prefForm.nightWallpaper) &&
    !activePresets.some((p) => p.url === activeWallpaperUrl);

  const userInfo = staffDirectoryDisplay(data?.user);

  return (
    <div
      data-tutorial-card="settings" ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${formId}-title`}
      className="workspace-settings-viewport operation-viewport fixed inset-0 z-50 pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="workspace-settings-panel operation-window relative w-full flex flex-col overflow-hidden"
      >
        <div
          ref={contentRef}
          className="flex-1 flex flex-col w-full h-full min-h-0 relative"
          style={{ opacity: 0 }}
        >

          <header className="workspace-settings-header operation-header">
            <div className="workspace-settings-heading">
              <button type="button" className="operation-close" onClick={triggerClose} aria-label="Fechar configurações">
                <X size={19} aria-hidden="true" />
              </button>
              <h1 id={`${formId}-title`} className="operation-title">Configurações da conta</h1>
              {workspaceModes && (
                <div ref={modeMenuRef} className="workspace-mode-group"
                  onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setModeOpen(false); }}>
                  <button ref={modeButtonRef} type="button" className="workspace-mode-trigger operation-close"
                    aria-label={`Modo: ${workspaceModes.find(({ id }) => id === activeWorkspaceMode)?.label || 'atual'}`}
                    aria-expanded={modeOpen} aria-controls={modeOpen ? `${formId}-modes` : undefined}
                    onClick={() => setModeOpen((open) => !open)}>
                    <Layers size={18} aria-hidden="true" />
                  </button>
                  {modeOpen && (
                    <ul id={`${formId}-modes`} ref={modeList.ref} {...modeList.dragProps}
                      className="workspace-mode-list no-scrollbar" aria-label="Modos disponíveis">
                      {workspaceModes.map(({ id, label, pending }) => (
                        <li key={id}>
                          <button type="button" disabled={pending} aria-current={activeWorkspaceMode === id ? 'true' : undefined}
                            onClick={() => {
                              setModeOpen(false);
                              if (activeWorkspaceMode !== id) onSelectWorkspaceMode(id);
                              else modeButtonRef.current?.focus();
                            }}>
                            <span>{label}{pending && <small>Em breve</small>}</span>
                            {activeWorkspaceMode === id && <Check size={16} aria-hidden="true" />}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            {renderNavigation(false)}
          </header>

          <div
            ref={scrollArea.ref}
            {...scrollArea.dragProps}
            className="workspace-settings-scroll no-scrollbar"
            data-has-action={hasFormAction}
          >
            {feedback.text && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center gap-2 shrink-0 ${
                  feedback.type === 'success'
                    ? 'bg-success-soft border-success/30 text-success'
                    : 'bg-danger-soft border-danger/30 text-danger'
                }`}
              >
                {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                <span>{feedback.text}</span>
              </div>
            )}

            {activeTab === 'tutorials' && tutorials && onReplayTutorial ? <TutorialSettings tutorials={tutorials} onReplay={onReplayTutorial} /> : activeTab === 'printer' && allowPrinter ? <PrinterContent /> : isLoading && !data ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-accent">
                <Loader2 size={28} className="animate-spin" />
                <span className="text-xs font-bold opacity-60">Carregando suas preferências...</span>
              </div>
            ) : isError && !data ? (
              <div className="workspace-settings-card" role="alert">Não foi possível carregar seu perfil. Feche e abra novamente as configurações.</div>
            ) : activeTab === 'appearance' ? (
              <div className="workspace-settings-stack">

                <div className="workspace-settings-card">
                  <div className="workspace-settings-tabs workspace-settings-wallpaper-modes" role="group" aria-label="Papel de parede por tema">
                    <button type="button" aria-pressed={wallpaperMode === 'day'}
                      disabled={isSavingPreferences || isProcessingImage} onClick={() => selectWallpaperMode('day')}>
                      <Sun size={15} aria-hidden="true" /> Dia
                    </button>
                    <button type="button" aria-pressed={wallpaperMode === 'night'}
                      disabled={isSavingPreferences || isProcessingImage} onClick={() => selectWallpaperMode('night')}>
                      <Moon size={15} aria-hidden="true" /> Noite
                    </button>
                  </div>

                  <div className="workspace-settings-wallpapers">
                    <button
                      type="button"
                      disabled={isProcessingImage || isSavingPreferences}
                      onClick={() => wallpaperInputRef.current?.click()}
                      className={`group relative aspect-16/10 rounded-xl overflow-hidden border border-dashed transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 workspace-settings-upload ${
                        isCustomUploaded ? 'border-(--color-ink)' : 'border-solid-border-strong'
                      }`}
                    >
                      {isCustomUploaded ? (
                        <>
                          <img src={activeWallpaperUrl} alt="Personalizado" className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-1 text-white px-2 text-center">
                            <Upload size={16} />
                            <span className="text-[11px] font-bold leading-tight">Trocar Imagem</span>
                          </div>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-ink-muted px-2 text-center">
                          {isProcessingImage ? <Loader2 size={18} className="animate-spin text-accent" /> : <Upload size={18} />}
                          <span className="text-[11px] font-bold text-ink leading-tight">Enviar Imagem</span>
                          <span className="text-[9.5px] opacity-70 leading-tight">JPG, PNG ou WebP</span>
                        </div>
                      )}
                    </button>
                    <input
                      ref={wallpaperInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleWallpaperUpload}
                      className="hidden"
                    />

                    {activePresets.map((preset) => {
                      const isSelected = activeWallpaperUrl === preset.url;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={isProcessingImage || isSavingPreferences}
                          onClick={() => applyWallpaperChange(wallpaperMode, preset.url)}
                          aria-pressed={isSelected}
                          className={`group relative aspect-16/10 rounded-xl overflow-hidden border transition-colors cursor-pointer text-left ${
                            isSelected
                              ? 'border-(--color-ink) ring-1 ring-inset ring-current'
                              : 'border-solid-border hover:border-(--color-ink)/50'
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt=""
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/15 to-transparent flex flex-col justify-between p-2">
                            <div className="flex justify-end">
                              {isSelected && (
                                <span className="w-5 h-5 rounded-full bg-white text-black flex items-center justify-center shadow-md">
                                  <Check size={12} strokeWidth={3} />
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-bold text-white truncate">{preset.label}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center">
                    <button
                      type="button"
                      disabled={isSavingPreferences || isProcessingImage}
                      onClick={handleResetWallpapers}
                      className="btn-secondary h-11 px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer border border-solid-border-strong"
                    >
                      <RotateCcw size={14} /> Restaurar Padrões
                    </button>

                  </div>
                </div>

              </div>
            ) : activeTab === 'profile' ? (
              <div className="workspace-settings-columns">

                <form id={formId} onSubmit={handleSaveProfile} className="workspace-settings-card">
                  <div className="workspace-settings-profile-head">
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        aria-label={profileForm.avatarBase64 ? 'Trocar foto' : 'Adicionar foto'}
                        disabled={isProcessingImage}
                        onClick={() => avatarInputRef.current?.click()}
                        className="workspace-settings-avatar relative group"
                      >
                        {profileForm.avatarBase64 ? (
                          <img src={profileForm.avatarBase64} alt="Avatar" className="w-full h-full object-cover" />
                        ) : (
                          <User size={28} className="text-ink-muted opacity-60" />
                        )}
                        <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Camera size={18} />
                        </div>
                      </button>
                      {profileForm.avatarBase64 && (
                        <button
                          type="button"
                          onClick={() => setProfileForm((prev) => ({ ...prev, avatarBase64: null }))}
                          className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-danger text-white flex items-center justify-center shadow-md cursor-pointer"
                          aria-label="Remover foto"
                          title="Remover foto"
                        >
                          <X size={12} />
                        </button>
                      )}
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                    </div>

                    <div className="flex flex-col min-w-0">
                      <strong className="text-base font-bold text-ink truncate">{userInfo?.name}</strong>
                      {userInfo?.directory && (
                        <span className="text-xs text-ink-muted flex items-center gap-1.5">
                          {(!userInfo.directory.name || !userInfo.directory.position || !userInfo.directory.sector) && <span className="inline-block w-2 h-2 rounded-full bg-red-500" aria-hidden="true" />}
                          {userInfo.directory.name && userInfo.directory.position && userInfo.directory.sector ? "Cadastro Sólides Gestão" : "Cadastro Sólides Gestão parcial"}
                        </span>
                      )}
                      <span className="text-xs text-ink-muted mt-0.5">
                        Foto do perfil
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="workspace-settings-caption"><User size={16} aria-hidden="true" /> Dados pessoais</h3>
                    <span className="text-[11px] text-ink-muted">Informações do seu perfil interno no Vórtice.</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${formId}-nickname`} className="text-xs font-semibold text-ink-muted">Apelido</label>
                      <input
                        type="text"
                        id={`${formId}-nickname`}
                        value={profileForm.nickname}
                        onChange={(e) => setProfileForm((prev) => ({ ...prev, nickname: e.target.value }))}
                        placeholder="Como prefere ser chamado"
                        className="pos-input h-11 font-bold"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${formId}-whatsapp`} className="text-xs font-semibold text-ink-muted">WhatsApp</label>
                      <input
                        type="tel"
                        id={`${formId}-whatsapp`}
                        value={profileForm.whatsapp}
                        onChange={(e) => setProfileForm((prev) => ({ ...prev, whatsapp: e.target.value }))}
                        placeholder="(21) 99999-9999"
                        className="pos-input h-11 font-semibold tabular-nums"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${formId}-emergencyName`} className="text-xs font-semibold text-ink-muted">Contato de Emergência</label>
                      <input
                        type="text"
                        id={`${formId}-emergencyName`}
                        value={profileForm.emergencyName}
                        onChange={(e) => setProfileForm((prev) => ({ ...prev, emergencyName: e.target.value }))}
                        placeholder="Nome do contato"
                        className="pos-input h-11 font-semibold"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${formId}-emergencyPhone`} className="text-xs font-semibold text-ink-muted">Telefone de Emergência</label>
                      <input
                        type="tel"
                        id={`${formId}-emergencyPhone`}
                        value={profileForm.emergencyPhone}
                        onChange={(e) => setProfileForm((prev) => ({ ...prev, emergencyPhone: e.target.value }))}
                        placeholder="(21) 98888-8888"
                        className="pos-input h-11 font-semibold tabular-nums"
                      />
                    </div>
                  </div>

                  <ProfileContactFields personal={data?.personal} form={profileForm} setForm={setProfileForm} formId={formId} />
                  <ProfileChatFields form={profileForm} setForm={setProfileForm} formId={formId} disabled={isSavingProfile} />
                </form>

                <div className="workspace-settings-stack min-w-0">
                <div className="workspace-settings-card h-fit">
                  <div>
                    <h3 className="workspace-settings-caption"><Briefcase size={16} aria-hidden="true" /> Dados de trabalho</h3>
                    <span className="text-[11px] text-ink-muted">Gerenciados pelo RH / Administração.</span>
                  </div>

                  <div className="flex flex-col gap-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted font-semibold flex items-center gap-1.5">
                        <User size={13} /> Login
                      </span>
                      <strong className="text-ink font-mono">{userInfo?.username || '-'}</strong>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted font-semibold flex items-center gap-1.5">
                        <Building2 size={13} /> Unidade
                      </span>
                      <strong className="text-ink truncate">{userInfo?.unitName || '-'}</strong>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted font-semibold flex items-center gap-1.5">
                        <Shield size={13} /> Permissão
                      </span>
                      <strong className="text-ink">{ROLE_LABELS[userInfo?.role] || userInfo?.role || '-'}</strong>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted font-semibold flex items-center gap-1.5">
                        <Briefcase size={13} /> Setor / Cargo
                      </span>
                      <strong className="text-ink truncate">
                        {[userInfo?.sector, userInfo?.position].filter(Boolean).join(' · ') || 'Não definido'}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted font-semibold flex items-center gap-1.5">
                        <Clock size={13} /> Turno Padrão
                      </span>
                      <strong className="text-ink">{userInfo?.schedule || 'Não definido'}</strong>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-solid-border">
                      <span className="text-ink-muted font-semibold flex items-center gap-1.5">
                        <CreditCard size={13} /> Crachá NFC
                      </span>
                      <span className={`font-bold ${userInfo?.hasBadgeKey ? 'text-success' : 'text-ink-muted'}`}>
                        {userInfo?.hasBadgeKey ? 'Vinculado' : 'Não vinculado'}
                      </span>
                    </div>
                  </div>
                </div>
                <ProfileRegistrationCard personal={data?.personal} email={userInfo?.email} />
                <SiteRegistrationCard registration={data?.siteRegistration} />
                </div>
              </div>
            ) : (
              <div className="workspace-settings-columns">

                <form id={formId} onSubmit={handlePasswordSubmit} className="workspace-settings-card">
                  <div>
                    <h3 className="workspace-settings-caption"><Shield size={16} aria-hidden="true" /> Alterar senha</h3>
                    <span className="text-[11px] text-ink-muted">Use no mínimo 6 caracteres. A alteração é registrada na auditoria.</span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${formId}-currentPassword`} className="text-xs font-semibold text-ink-muted">Senha Atual</label>
                    <div className="relative">
                      <input
                        type={showPasswords.current ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        id={`${formId}-currentPassword`}
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                        placeholder="Digite sua senha atual"
                        className="pos-input h-11 pr-11 font-semibold"
                      />
                      <button
                        type="button"
                        aria-label={showPasswords.current ? 'Ocultar senha atual' : 'Mostrar senha atual'}
                        onClick={() => setShowPasswords((prev) => ({ ...prev, current: !prev.current }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showPasswords.current ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${formId}-newPassword`} className="text-xs font-semibold text-ink-muted">Nova Senha</label>
                    <div className="relative">
                      <input
                        type={showPasswords.next ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        id={`${formId}-newPassword`}
                        value={passwordForm.newPassword}
                        onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                        placeholder="Mínimo de 6 caracteres"
                        className="pos-input h-11 pr-11 font-semibold"
                      />
                      <button
                        type="button"
                        aria-label={showPasswords.next ? 'Ocultar senha nova' : 'Mostrar senha nova'}
                        onClick={() => setShowPasswords((prev) => ({ ...prev, next: !prev.next }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showPasswords.next ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${formId}-confirmPassword`} className="text-xs font-semibold text-ink-muted">Confirmar Nova Senha</label>
                    <div className="relative">
                      <input
                        type={showPasswords.confirm ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        id={`${formId}-confirmPassword`}
                        value={passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                        placeholder="Repita a nova senha"
                        className="pos-input h-11 pr-11 font-semibold"
                      />
                      <button
                        type="button"
                        aria-label={showPasswords.confirm ? 'Ocultar senha de confirmação' : 'Mostrar senha de confirmação'}
                        onClick={() => setShowPasswords((prev) => ({ ...prev, confirm: !prev.confirm }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showPasswords.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                </form>

                <div className="workspace-settings-card h-fit">
                  <div>
                    <h3 className="workspace-settings-caption"><Volume2 size={16} aria-hidden="true" /> Alertas sonoros</h3>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl workspace-settings-upload">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 flex items-center justify-center text-ink-muted shrink-0">
                        {prefForm.soundNotifications ? <Volume2 size={18} /> : <VolumeX size={18} className="opacity-50" />}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <strong className="text-xs font-bold text-ink">Notificações e chat</strong>
                        <span className="text-[11px] text-ink-muted">
                          {prefForm.soundNotifications ? 'Ativado neste perfil' : 'Silenciado'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-label="Som de notificações e chat"
                      aria-checked={prefForm.soundNotifications}
                      disabled={isSavingPreferences}
                      onClick={handleToggleSound}
                      className={`w-12 h-7 rounded-full p-0.5 transition-colors border cursor-pointer flex items-center shrink-0 ${
                        prefForm.soundNotifications ? 'bg-accent border-white/20' : 'bg-solid-card border-solid-border-strong'
                      }`}
                    >
                      <div
                        className={`w-5.5 h-5.5 bg-white rounded-full shadow-md transition-transform ${
                          prefForm.soundNotifications ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => playNotificationChime('notification')}
                    className="btn-secondary h-10 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer border border-solid-border-strong"
                  >
                    <Volume2 size={14} /> Testar Som de Alerta
                  </button>
                </div>

              </div>
            )}
          </div>

          {hasFormAction && data && (
            <div className="workspace-settings-action">
              <button type="submit" form={formId} className="btn-primary"
                disabled={activeTab === 'profile'
                  ? isSavingProfile || isProcessingImage
                  : isChangingPassword || !passwordForm.currentPassword || !passwordForm.newPassword || !passwordForm.confirmPassword}>
                {(isSavingProfile || isChangingPassword) ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} aria-hidden="true" />}
                {activeTab === 'profile' ? 'Salvar perfil' : 'Atualizar senha'}
              </button>
            </div>
          )}
        </div>
      </div>
      {renderNavigation(true)}
    </div>
  );
}
