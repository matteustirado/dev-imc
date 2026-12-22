import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useEffect, useState } from 'react';
import {
  X,
  Building2,
  Banknote,
  Power,
  ShieldAlert,
  Wallet,
  Settings2,
  Save,
  Loader2,
  Music2
} from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useSystem } from './useSystem';
import { SystemSettings } from './SystemSettings';
import { useDjSettings } from './useDjSettings';
import { DjSystemSettings } from './DjSystemSettings';

export function SystemModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);

  const { state, actions, mutations } = useSystem();
  const { settings, isLoading, activeTab } = state;

  const dj = useDjSettings(true);

  const [formData, setFormData] = useState(null);
  const [djFormData, setDjFormData] = useState(null);
  const [djSaveError, setDjSaveError] = useState('');
  const [djSaveSuccess, setDjSaveSuccess] = useState('');
  const [isConfirmModalOpen, setConfirmModalOpen] = useState(false);

  const isDjTab = activeTab === 'dj';

  useEffect(() => {
    if (settings) setFormData(settings);
  }, [settings]);

  useEffect(() => {
    if (dj.settings) {
      setDjFormData({
        djEnabled: dj.settings.djEnabled,
        jukeboxEnabled: dj.settings.jukeboxEnabled,
        jukeboxStartMinute: dj.settings.jukeboxStartMinute,
        jukeboxEndMinute: dj.settings.jukeboxEndMinute,
        jukeboxProductId: dj.settings.jukeboxProductId,
        trackCooldownMin: dj.settings.trackCooldownMin,
        artistCooldownMin: dj.settings.artistCooldownMin,
        maxRequestsPerWindow: dj.settings.maxRequestsPerWindow,
        requestWindowMin: dj.settings.requestWindowMin,
        screenBannerEnabled: dj.settings.screenBannerEnabled,
        screenBannerUrl: dj.settings.screenBannerUrl,
        screenBannerPosition: dj.settings.screenBannerPosition
      });
    }
  }, [dj.settings]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (isConfirmModalOpen) {
          e.preventDefault();
          e.stopPropagation();
          setConfirmModalOpen(false);
        } else {
          e.stopPropagation();
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isConfirmModalOpen, triggerClose]);

  const handleConfirmSave = () => {
    if (isDjTab) {
      setDjSaveError('');
      setDjSaveSuccess('');
      dj.saveMutation.mutate(djFormData, {
        onSuccess: () => {
          setConfirmModalOpen(false);
          setDjSaveSuccess('Configurações do Modo DJ salvas e sincronizadas.');
        },
        onError: (err) => {
          setConfirmModalOpen(false);
          setDjSaveError(err.response?.data?.error || 'Erro ao salvar configurações do Modo DJ.');
        }
      });
      return;
    }

    mutations.saveMutation.mutate(formData, {
      onSuccess: () => {
        setConfirmModalOpen(false);
      }
    });
  };

  const isSaving = isDjTab ? dj.saveMutation.isPending : mutations.saveMutation.isPending;
  const canSave = isDjTab ? Boolean(djFormData) : Boolean(formData);

  const menuItems = [
    { id: 'general', label: 'Empresa', icon: Building2 },
    { id: 'pricing', label: 'Precificação', icon: Banknote },
    { id: 'finance', label: 'Financeiro', icon: Wallet },
    { id: 'operation', label: 'Operação', icon: Power },
    { id: 'security', label: 'Segurança', icon: ShieldAlert },
    { id: 'dj', label: 'Modo DJ', icon: Music2 }
  ];

  return (
    <div
      ref={backdropRef}
      className="workspace-wide-viewport fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
      onClick={(e) => {
        if (e.target === backdropRef.current && !isConfirmModalOpen) triggerClose();
      }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="workspace-wide-panel surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl transition-all duration-500 ease-out"
      >
        <div
          ref={contentRef}
          className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.04)_0%,transparent_60%)] relative"
          style={{ opacity: 0 }}
        >
          <div className="workspace-wide-header flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 z-20">
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={triggerClose}
                className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate flex items-center gap-2">
                  Sistemas & Configurações
                </h1>
                <p className="text-xs opacity-60 mt-0.5">Parâmetros globais, hardware e regras de negócio.</p>
              </div>
              <ModuleChatButton />
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={() => setConfirmModalOpen(true)}
                disabled={!canSave || isSaving}
                type="button" aria-label="Salvar alterações" title="Salvar alterações"
                className="workspace-system-save btn-primary h-10! px-6! rounded-xl! shadow-md text-[13px]! whitespace-nowrap"
              >
                {isSaving ? <Loader2 size={16} className="animate-spin" /> : <><Save className="workspace-mobile-icon" size={17} aria-hidden="true" /><span>Salvar alterações</span></>}
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-0 relative p-8">
            <div className="bg-solid-panel rounded-3xl p-3 flex items-center gap-3 mb-6 shrink-0 shadow-sm border border-solid-border-strong overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-2 w-full justify-between sm:justify-start">
                {menuItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setDjSaveError('');
                      setDjSaveSuccess('');
                      actions.setActiveTab(item.id);
                    }}
                    className={`px-5 h-11 rounded-xl text-[13px] font-bold transition-all flex items-center gap-2 border cursor-pointer whitespace-nowrap ${
                      activeTab === item.id
                        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                        : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
                    }`}
                  >
                    <item.icon size={16} strokeWidth={activeTab === item.id ? 2.5 : 2} />
                    <span className="hidden sm:inline">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 relative bg-transparent rounded-3xl overflow-hidden">
              {isDjTab ? (
                dj.isLoading || !djFormData ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                    <Loader2 size={32} className="animate-spin text-accent" />
                    <span className="text-[13px] font-bold text-ink-muted">Carregando configurações do Modo DJ...</span>
                  </div>
                ) : (
                  <DjSystemSettings
                    formData={djFormData}
                    setFormData={setDjFormData}
                    products={dj.products}
                    saveError={djSaveError}
                    saveSuccess={djSaveSuccess}
                  />
                )
              ) : isLoading || !formData ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <Loader2 size={32} className="animate-spin text-accent" />
                  <span className="text-[13px] font-bold text-ink-muted">Carregando parâmetros...</span>
                </div>
              ) : (
                <SystemSettings
                  formData={formData}
                  setFormData={setFormData}
                  activeTab={activeTab}
                />
              )}
            </div>
          </div>

          {isConfirmModalOpen && (
            <div
              className="absolute inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200"
              onClick={() => setConfirmModalOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-85 animate-in zoom-in-95 duration-200"
              >
                <div className="flex flex-col gap-2 text-center">
                  <div className="w-14 h-14 rounded-full bg-accent-soft text-accent flex items-center justify-center mx-auto mb-1">
                    <Settings2 size={24} strokeWidth={2.5} />
                  </div>
                  <h3 className="text-lg font-bold text-ink tracking-tight">
                    {isDjTab ? 'Aplicar Configurações do Modo DJ?' : 'Aplicar Configurações?'}
                  </h3>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {isDjTab
                      ? 'As regras da Jukebox, item na comanda e banner do Telão de Clipes serão atualizados imediatamente para todos os terminais.'
                      : 'As alterações podem impactar o motor de precificação, hardware da portaria e as regras do PDV de forma instantânea. Tem certeza que deseja salvar?'}
                  </p>
                </div>
                {!isDjTab && mutations.saveMutation.isError && (
                  <p role="alert" className="text-xs text-danger">{mutations.saveMutation.error?.response?.data?.error || 'Não foi possível salvar as configurações.'}</p>
                )}
                <div className="flex items-center gap-3 mt-4">
                  <button
                    onClick={() => setConfirmModalOpen(false)}
                    className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm"
                  >
                    Revisar
                  </button>
                  <button
                    onClick={handleConfirmSave}
                    className="btn-primary flex-1 h-11! text-[13px]! shadow-md cursor-pointer"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
