import { useState, useEffect, useRef } from 'react';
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
  Clock
} from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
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
  onPreviewWallpapers
}) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const {
    data,
    isLoading,
    updateProfile,
    isSavingProfile,
    updatePreferences,
    isSavingPreferences,
    changePassword,
    isChangingPassword
  } = useProfile(true);

  const [activeTab, setActiveTab] = useState('appearance');
  const [wallpaperMode, setWallpaperMode] = useState(currentTheme === 'day' ? 'day' : 'night');

  const [prefForm, setPrefForm] = useState({
    dayWallpaper: null,
    nightWallpaper: null,
    soundNotifications: true
  });

  const [profileForm, setProfileForm] = useState({
    nickname: '',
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
  const avatarInputRef = useRef(null);
  const scrollArea = useDragScroll();

  useEffect(() => {
    if (!data) return;
    setPrefForm({
      dayWallpaper: data.preferences?.dayWallpaper || null,
      nightWallpaper: data.preferences?.nightWallpaper || null,
      soundNotifications: data.preferences?.soundNotifications ?? true
    });
    setProfileForm({
      nickname: data.profile?.nickname || '',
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

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [triggerClose]);

  const showNotice = (type, text) => {
    setFeedback({ type, text });
    if (type === 'success') {
      setTimeout(() => {
        setFeedback((prev) => (prev.text === text ? { type: '', text: '' } : prev));
      }, 4000);
    }
  };

  const applyWallpaperChange = (mode, urlValue) => {
    const nextPref = {
      ...prefForm,
      ...(mode === 'day' ? { dayWallpaper: urlValue } : { nightWallpaper: urlValue })
    };
    setPrefForm(nextPref);
    if (onPreviewWallpapers) {
      onPreviewWallpapers({
        day: nextPref.dayWallpaper,
        night: nextPref.nightWallpaper
      });
    }
    if (onThemeChange) {
      onThemeChange(mode);
    }
  };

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
      applyWallpaperChange(wallpaperMode, compressed);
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

  const handleSaveAppearance = async () => {
    setFeedback({ type: '', text: '' });
    try {
      await updatePreferences({
        dayWallpaper: prefForm.dayWallpaper,
        nightWallpaper: prefForm.nightWallpaper,
        soundNotifications: prefForm.soundNotifications
      });
      if (onPreviewWallpapers) onPreviewWallpapers(null);
      showNotice('success', 'Planos de fundo salvos com sucesso.');
    } catch (err) {
      showNotice('error', err.response?.data?.error || 'Erro ao salvar planos de fundo.');
    }
  };

  const handleResetWallpapers = async () => {
    const nextPref = {
      ...prefForm,
      dayWallpaper: null,
      nightWallpaper: null
    };
    setPrefForm(nextPref);
    if (onPreviewWallpapers) {
      onPreviewWallpapers({ day: null, night: null });
    }
    try {
      await updatePreferences({
        dayWallpaper: null,
        nightWallpaper: null
      });
      if (onPreviewWallpapers) onPreviewWallpapers(null);
      showNotice('success', 'Planos de fundo restaurados para o padrão do sistema.');
    } catch (err) {
      showNotice('error', err.response?.data?.error || 'Erro ao restaurar padrões.');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      await updateProfile(profileForm);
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

  const topTabClass = (isActive) =>
    `h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer whitespace-nowrap ${
      isActive
        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
    }`;

  const pillClass = (isActive) =>
    `border transition-all cursor-pointer ${
      isActive
        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
    }`;

  const activePresets = wallpaperMode === 'day' ? DAY_WALLPAPER_PRESETS : NIGHT_WALLPAPER_PRESETS;
  const activeWallpaperUrl =
    wallpaperMode === 'day'
      ? (prefForm.dayWallpaper || DEFAULT_DAY_WALLPAPER)
      : (prefForm.nightWallpaper || DEFAULT_NIGHT_WALLPAPER);

  const isCustomUploaded =
    Boolean(wallpaperMode === 'day' ? prefForm.dayWallpaper : prefForm.nightWallpaper) &&
    !activePresets.some((p) => p.url === activeWallpaperUrl);

  const userInfo = data?.user;

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl transition-all duration-500 ease-out"
      >
        <div
          ref={contentRef}
          className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.04)_0%,transparent_60%)] relative"
          style={{ opacity: 0 }}
        >

          <div className="flex flex-wrap justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 z-20 gap-4">
            <div className="flex items-center gap-5 min-w-0">
              <button
                type="button"
                onClick={triggerClose}
                className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">Configurações Pessoais</h1>
                <p className="text-xs opacity-60 mt-0.5 truncate">Personalize seu ambiente, perfil e segurança de acesso.</p>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => { setActiveTab('appearance'); setFeedback({ type: '', text: '' }); }}
                className={topTabClass(activeTab === 'appearance')}
              >
                <Palette size={15} /> Aparência & Fundos
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('profile'); setFeedback({ type: '', text: '' }); }}
                className={topTabClass(activeTab === 'profile')}
              >
                <User size={15} /> Meu Perfil
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('security'); setFeedback({ type: '', text: '' }); }}
                className={topTabClass(activeTab === 'security')}
              >
                <Shield size={15} /> Segurança & Alertas
              </button>
            </div>
          </div>

          <div
            ref={scrollArea.ref}
            {...scrollArea.dragProps}
            className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-8 flex flex-col gap-6 cursor-grab active:cursor-grabbing select-none"
          >
            {feedback.text && (
              <div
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

            {isLoading && !data ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-accent">
                <Loader2 size={28} className="animate-spin" />
                <span className="text-xs font-bold opacity-60">Carregando suas preferências...</span>
              </div>
            ) : activeTab === 'appearance' ? (
              <div className="flex flex-col gap-6 shrink-0">

                <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-solid-border pb-4">
                    <div className="flex flex-col gap-0.5">
                      <h2 className="text-sm font-bold text-ink">Plano de Fundo Pessoal</h2>
                      <p className="text-xs text-ink-muted">Escolha um fundo exclusivo para o Modo Dia e outro para o Modo Noite.</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setWallpaperMode('night');
                          if (onThemeChange) onThemeChange('night');
                        }}
                        className={`h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${pillClass(wallpaperMode === 'night')}`}
                      >
                        <Moon size={14} /> Fundo Noite
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWallpaperMode('day');
                          if (onThemeChange) onThemeChange('day');
                        }}
                        className={`h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${pillClass(wallpaperMode === 'day')}`}
                      >
                        <Sun size={14} /> Fundo Dia
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    <button
                      type="button"
                      disabled={isProcessingImage}
                      onClick={() => wallpaperInputRef.current?.click()}
                      className={`group relative aspect-16/10 rounded-xl overflow-hidden border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 bg-solid-panel hover:bg-solid-border ${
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
                          onClick={() => applyWallpaperChange(wallpaperMode, preset.url)}
                          className={`group relative aspect-16/10 rounded-xl overflow-hidden border-2 transition-all cursor-pointer text-left ${
                            isSelected
                              ? 'border-(--color-ink) shadow-lg scale-[1.02]'
                              : 'border-solid-border hover:border-(--color-ink)/50'
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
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

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-solid-border">
                    <button
                      type="button"
                      disabled={isSavingPreferences}
                      onClick={handleResetWallpapers}
                      className="btn-secondary h-11 px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer border border-solid-border-strong"
                    >
                      <RotateCcw size={14} /> Restaurar Padrões
                    </button>

                    <button
                      type="button"
                      disabled={isSavingPreferences || isProcessingImage}
                      onClick={handleSaveAppearance}
                      className="btn-primary h-11! px-7! rounded-xl! text-xs! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isSavingPreferences ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                      Salvar Aparência
                    </button>
                  </div>
                </div>

              </div>
            ) : activeTab === 'profile' ? (
              <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6 shrink-0">

                <form onSubmit={handleSaveProfile} className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5">
                  <div className="flex items-center gap-5 border-b border-solid-border pb-5">
                    <div className="relative shrink-0">
                      <div
                        onClick={() => avatarInputRef.current?.click()}
                        className="w-20 h-20 rounded-2xl bg-solid-panel border border-solid-border-strong overflow-hidden flex items-center justify-center cursor-pointer relative group"
                      >
                        {profileForm.avatarBase64 ? (
                          <img src={profileForm.avatarBase64} alt="Avatar" className="w-full h-full object-cover" />
                        ) : (
                          <User size={28} className="text-ink-muted opacity-60" />
                        )}
                        <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Camera size={18} />
                        </div>
                      </div>
                      {profileForm.avatarBase64 && (
                        <button
                          type="button"
                          onClick={() => setProfileForm((prev) => ({ ...prev, avatarBase64: null }))}
                          className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-danger text-white flex items-center justify-center shadow-md cursor-pointer"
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
                      <span className="text-xs text-ink-muted mt-0.5">
                        Clique na foto para atualizar seu avatar no chat e no painel.
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-ink-muted">Apelido de Exibição</label>
                      <input
                        type="text"
                        value={profileForm.nickname}
                        onChange={(e) => setProfileForm((prev) => ({ ...prev, nickname: e.target.value }))}
                        placeholder="Como prefere ser chamado"
                        className="pos-input h-11 font-bold"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-ink-muted">WhatsApp</label>
                      <input
                        type="text"
                        value={profileForm.whatsapp}
                        onChange={(e) => setProfileForm((prev) => ({ ...prev, whatsapp: e.target.value }))}
                        placeholder="(21) 99999-9999"
                        className="pos-input h-11 font-semibold tabular-nums"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-ink-muted">Contato de Emergência</label>
                      <input
                        type="text"
                        value={profileForm.emergencyName}
                        onChange={(e) => setProfileForm((prev) => ({ ...prev, emergencyName: e.target.value }))}
                        placeholder="Nome do contato"
                        className="pos-input h-11 font-semibold"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-ink-muted">Telefone de Emergência</label>
                      <input
                        type="text"
                        value={profileForm.emergencyPhone}
                        onChange={(e) => setProfileForm((prev) => ({ ...prev, emergencyPhone: e.target.value }))}
                        placeholder="(21) 98888-8888"
                        className="pos-input h-11 font-semibold tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-solid-border flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingProfile || isProcessingImage}
                      className="btn-primary h-11! px-7! rounded-xl! text-xs! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isSavingProfile ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                      Salvar Perfil
                    </button>
                  </div>
                </form>

                <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4 h-fit">
                  <div className="border-b border-solid-border pb-3">
                    <h3 className="text-sm font-bold text-ink">Dados Institucionais</h3>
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

              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-6 shrink-0">

                <form onSubmit={handlePasswordSubmit} className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4">
                  <div className="border-b border-solid-border pb-3">
                    <h3 className="text-sm font-bold text-ink">Alterar Senha de Acesso</h3>
                    <span className="text-[11px] text-ink-muted">Use no mínimo 6 caracteres. A alteração é registrada na auditoria.</span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted">Senha Atual</label>
                    <div className="relative">
                      <input
                        type={showPasswords.current ? 'text' : 'password'}
                        required
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                        placeholder="Digite sua senha atual"
                        className="pos-input h-11 pr-11 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((prev) => ({ ...prev, current: !prev.current }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showPasswords.current ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted">Nova Senha</label>
                    <div className="relative">
                      <input
                        type={showPasswords.next ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={passwordForm.newPassword}
                        onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                        placeholder="Mínimo de 6 caracteres"
                        className="pos-input h-11 pr-11 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((prev) => ({ ...prev, next: !prev.next }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showPasswords.next ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted">Confirmar Nova Senha</label>
                    <div className="relative">
                      <input
                        type={showPasswords.confirm ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                        placeholder="Repita a nova senha"
                        className="pos-input h-11 pr-11 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((prev) => ({ ...prev, confirm: !prev.confirm }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showPasswords.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-solid-border flex justify-end">
                    <button
                      type="submit"
                      disabled={
                        isChangingPassword ||
                        !passwordForm.currentPassword ||
                        !passwordForm.newPassword ||
                        !passwordForm.confirmPassword
                      }
                      className="btn-primary h-11! px-7! rounded-xl! text-xs! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-40"
                    >
                      {isChangingPassword ? <Loader2 size={15} className="animate-spin" /> : <Shield size={15} />}
                      Atualizar Senha
                    </button>
                  </div>
                </form>

                <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 h-fit">
                  <div className="border-b border-solid-border pb-3">
                    <h3 className="text-sm font-bold text-ink">Alertas Sonoros</h3>
                    <span className="text-[11px] text-ink-muted">Feedback discreto para novas mensagens do chat e notificações prioritárias.</span>
                  </div>

                  <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-solid-panel border border-solid-border">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-solid-card border border-solid-border-strong flex items-center justify-center text-ink shrink-0">
                        {prefForm.soundNotifications ? <Volume2 size={18} /> : <VolumeX size={18} className="opacity-50" />}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <strong className="text-xs font-bold text-ink">Som de Notificações & Chat</strong>
                        <span className="text-[11px] text-ink-muted">
                          {prefForm.soundNotifications ? 'Ativado neste perfil' : 'Silenciado'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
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

        </div>
      </div>
    </div>
  );
}