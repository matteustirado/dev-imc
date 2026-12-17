import { useState, useMemo } from 'react';
import {
  ArrowUpRight,
  Globe,
  Layers,
  Newspaper,
  Ticket,
  Mail,
  Plus,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
  Sparkles,
  Image as ImageIcon,
  MapPin,
  Wine,
  Activity,
  Music2
} from 'lucide-react';
import { StageReveal } from '../components/common/StageReveal';
import { useDragToScroll } from '../hooks/useDragToScroll';
import { formatCurrency } from '../components/checkin/useCheckIn';
import {
  useMarketingSiteConfig,
  useMarketingPosts,
  useMarketingCoupons,
  useMarketingContacts
} from '../components/marketing/useMarketing';
import { MarketingQuickNav } from '../components/marketing/MarketingQuickNav';
import { MarketingSectionModal } from '../components/marketing/MarketingSectionModal';
import { MarketingSiteTab } from '../components/marketing/MarketingSiteTab';
import { MarketingSpacesTab } from '../components/marketing/MarketingSpacesTab';
import { MarketingPostsTab } from '../components/marketing/MarketingPostsTab';
import { MarketingCouponsTab } from '../components/marketing/MarketingCouponsTab';
import { MarketingContactsTab } from '../components/marketing/MarketingContactsTab';

const PRICING_GROUP_LABELS = {
  mon_wed: 'Seg a Qua',
  thu_sun: 'Qui a Dom',
  holidays: 'Feriados'
};

const CONTACT_STATUS_BADGE = {
  RECEIVED: { label: 'Novo', cls: 'bg-sky-500/15 border-sky-500/30 text-sky-400' },
  READ: { label: 'Lido', cls: 'bg-amber-500/15 border-amber-500/30 text-amber-400' },
  REPLIED: { label: 'Respondido', cls: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' },
  ARCHIVED: { label: 'Arquivado', cls: 'bg-white/10 border-white/15 text-white/60' }
};

function formatShortDate(iso) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function Marketing() {
  const [activeModal, setActiveModal] = useState(null);

  const siteConfigData = useMarketingSiteConfig();
  const postsData = useMarketingPosts();
  const couponsData = useMarketingCoupons();
  const contactsData = useMarketingContacts();

  const contactsFeedDrag = useDragToScroll('y');
  const pulseDrag = useDragToScroll('y');

  const config = siteConfigData.config;
  const livePreview = siteConfigData.livePreview;

  const metrics = useMemo(() => {
    const spaces = Array.isArray(config?.spaces) ? config.spaces : [];
    const zonesCount = spaces
      .filter((s) => s.id !== 'drinks')
      .reduce((acc, s) => acc + (Array.isArray(s.zones) ? s.zones.length : 0), 0);
    const drinksSpace = spaces.find((s) => s.id === 'drinks');
    const drinksCount = Array.isArray(drinksSpace?.items) ? drinksSpace.items.length : 0;

    const backdrops = config?.media?.actBackdrops || {};
    const filledBackdrops = Object.values(backdrops).filter((v) => Boolean(String(v || '').trim())).length;

    const activeSocials = (Array.isArray(config?.socialLinks) ? config.socialLinks : []).filter(
      (s) => s && s.enabled !== false && Boolean(String(s.url || '').trim())
    ).length;

    const publishedCoupons = couponsData.coupons.filter((c) => c.publishOnSite && c.isActive);
    const totalClaims = publishedCoupons.reduce((acc, c) => acc + (c.stats?.totalClaims || 0), 0);

    return {
      occupancyVisible: config ? Boolean(config.occupancyVisible) : true,
      nowPlayingVisible: config ? Boolean(config.nowPlayingVisible) : false,
      occupancyCount: livePreview?.occupancyCount ?? 0,
      zonesCount,
      drinksCount,
      filledBackdrops,
      activeSocials,
      publishedPostsCount: postsData.counts?.PUBLISHED || 0,
      draftPostsCount: postsData.counts?.DRAFT || 0,
      publishedCouponsCount: publishedCoupons.length,
      totalClaims,
      unreadContactsCount: contactsData.counts?.RECEIVED || 0,
      totalContactsCount: contactsData.counts?.ALL || 0
    };
  }, [config, livePreview, postsData.counts, couponsData.coupons, contactsData.counts]);

  const recentMessages = useMemo(() => {
    return (contactsData.messages || []).slice(0, 6);
  }, [contactsData.messages]);

  const handleOpenSection = (id, e, options = {}) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const rect = e?.currentTarget ? e.currentTarget.getBoundingClientRect() : null;
    setActiveModal({ id, rect, ...options });
  };

  const handleCloseModal = () => setActiveModal(null);

  const handleQuickSwitch = (sectionId) => {
    if (!sectionId) {
      handleCloseModal();
      return;
    }
    setActiveModal({ id: sectionId, rect: null });
  };

  const handleQuickToggleOccupancy = (e) => {
    e.stopPropagation();
    if (!config || siteConfigData.saveConfigMutation.isPending) return;
    siteConfigData.saveConfigMutation.mutate({
      occupancyVisible: !config.occupancyVisible
    });
  };

  const handleQuickToggleNowPlaying = (e) => {
    e.stopPropagation();
    if (!config || siteConfigData.saveConfigMutation.isPending) return;
    siteConfigData.saveConfigMutation.mutate({
      nowPlayingVisible: !config.nowPlayingVisible
    });
  };

  const pricingGroups = livePreview?.pricing?.groups || [];
  const holidaysCount = livePreview?.pricing?.holidays?.length || 0;

  const getModalRightMeta = () => {
    if (!activeModal) return null;
    if (activeModal.id === 'site') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Lotação Site</span>
          <span className={`text-sm font-bold tabular-nums ${metrics.occupancyVisible ? 'text-emerald-400' : 'text-amber-400'}`}>
            {metrics.occupancyVisible ? `Visível (${metrics.occupancyCount})` : 'Oculta'}
          </span>
        </div>
      );
    }
    if (activeModal.id === 'spaces') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Conteúdo</span>
          <span className="text-sm font-bold text-accent tabular-nums">
            {metrics.zonesCount} zonas · {metrics.drinksCount} drinks
          </span>
        </div>
      );
    }
    if (activeModal.id === 'posts') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Feed Público</span>
          <span className="text-sm font-bold text-emerald-400 tabular-nums">
            {metrics.publishedPostsCount} publicados
          </span>
        </div>
      );
    }
    if (activeModal.id === 'coupons') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Ativos no Site</span>
          <span className="text-sm font-bold text-accent tabular-nums">
            {metrics.publishedCouponsCount} campanhas
          </span>
        </div>
      );
    }
    if (activeModal.id === 'contacts') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Novas Mensagens</span>
          <span className="text-sm font-bold text-emerald-400 tabular-nums">
            {metrics.unreadContactsCount} pendentes
          </span>
        </div>
      );
    }
    return null;
  };

  return (
    <>
      <StageReveal className="pointer-events-auto w-[min(1360px,calc(100vw-16px))] md:w-[min(1360px,calc(100vw-32px))] max-h-full overflow-y-auto no-scrollbar flex flex-col gap-5 md:gap-6 px-3 py-4 md:px-5 md:py-5">

        <MarketingQuickNav
          activeModule={activeModal?.id || null}
          onSwitch={handleQuickSwitch}
          unreadContacts={metrics.unreadContactsCount}
        />

        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 shrink-0">

          <div
            onClick={(e) => handleOpenSection('site', e, { initialSubTab: 'hero' })}
            className="min-h-42 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative"
          >
            <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Site & Identidade</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1 leading-snug">Hero, Mídias & Legal</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <Globe size={15} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex-1 flex items-center justify-between w-full mt-3 gap-2">
                <span className="text-[13px] font-semibold opacity-70 shrink-0">Lotação ao vivo</span>
                <span className={`text-[13px] font-bold tabular-nums text-right truncate ${metrics.occupancyVisible ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {metrics.occupancyVisible ? `Visível (${metrics.occupancyCount})` : 'Oculta'}
                </span>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              <button
                type="button"
                onClick={(e) => handleOpenSection('site', e, { initialSubTab: 'media' })}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity border-r border-current/10 cursor-pointer"
              >
                <ImageIcon size={13} className="text-accent shrink-0" />
                <span>Mídias</span>
              </button>
              <button
                type="button"
                onClick={(e) => handleOpenSection('site', e, { initialSubTab: 'location' })}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <MapPin size={13} className="text-accent shrink-0" />
                <span>Localização</span>
              </button>
            </div>
          </div>

          <div
            onClick={(e) => handleOpenSection('spaces', e, { initialSpaceId: 'space-1' })}
            className="min-h-42 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative"
          >
            <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Espaços & Drinks</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1 leading-snug">Tour Virtual & Carta</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-amber flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <Layers size={15} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex-1 flex items-center justify-between w-full mt-3 gap-2">
                <span className="text-[13px] font-semibold opacity-70 shrink-0">Cadastrados</span>
                <span className="text-[13px] font-bold tabular-nums text-right truncate">
                  {metrics.zonesCount} zonas · {metrics.drinksCount} drinks
                </span>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              <button
                type="button"
                onClick={(e) => handleOpenSection('spaces', e, { initialSpaceId: 'space-1' })}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity border-r border-current/10 cursor-pointer"
              >
                <Layers size={13} className="text-amber-400 shrink-0" />
                <span>Zonas</span>
              </button>
              <button
                type="button"
                onClick={(e) => handleOpenSection('spaces', e, { initialSpaceId: 'drinks' })}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 text-[12px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Wine size={13} className="text-amber-400 shrink-0" />
                <span>Drinks</span>
              </button>
            </div>
          </div>

          <div
            onClick={(e) => handleOpenSection('posts', e, { initialMode: 'list' })}
            className="min-h-42 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative"
          >
            <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Novidades & Blog</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1 leading-snug">Agenda & Artigos</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-emerald flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <Newspaper size={15} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex-1 flex items-center justify-between w-full mt-3 gap-2">
                <span className="text-[13px] font-semibold opacity-70 shrink-0">Publicações</span>
                <span className="text-[13px] font-bold tabular-nums text-right truncate">
                  {metrics.publishedPostsCount} no ar · {metrics.draftPostsCount} rasc.
                </span>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              <button
                type="button"
                onClick={(e) => handleOpenSection('posts', e, { initialMode: 'editor' })}
                className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <span>Nova Publicação</span>
                <Plus size={15} className="text-emerald-400 shrink-0" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => handleOpenSection('coupons', e)}
            className="min-h-42 lg:aspect-4/3 surface-glass-card rounded-3xl md:rounded-4xl flex flex-col overflow-hidden transition-all duration-300 lg:hover:-translate-y-1 lg:hover:scale-105 group cursor-pointer relative"
          >
            <div className="flex-1 p-5 md:p-6 flex flex-col relative z-10">
              <div className="flex items-start justify-between gap-3 w-full shrink-0">
                <div className="min-w-0">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">Cupons do Site</h2>
                  <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1 leading-snug">Convites Nominais</p>
                </div>
                <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                  <Ticket size={15} strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex-1 flex items-center justify-between w-full mt-3 gap-2">
                <span className="text-[13px] font-semibold opacity-70 shrink-0">No portal</span>
                <span className="text-[13px] font-bold tabular-nums text-right truncate">
                  {metrics.publishedCouponsCount} ativos · {metrics.totalClaims} emitidos
                </span>
              </div>
            </div>

            <div className="flex h-11 md:h-12 border-t border-current/10 bg-current/5 shrink-0 relative z-10">
              <button
                type="button"
                onClick={(e) => handleOpenSection('coupons', e)}
                className="flex-1 flex items-center justify-between px-5 md:px-6 text-[12.5px] font-bold opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <span>Gerenciar Campanhas</span>
                <ArrowUpRight size={14} className="text-accent shrink-0" />
              </button>
            </div>
          </div>
        </div>

        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 lg:h-76 shrink-0">

          <div className="lg:col-span-7 surface-glass rounded-3xl md:rounded-4xl flex flex-col overflow-hidden relative">
            <div className="flex items-start justify-between gap-3 p-5 md:p-6 pb-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">
                    Contato Geral
                  </h2>
                  {metrics.unreadContactsCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-accent text-white text-[10.5px] font-black tabular-nums shadow-sm">
                      {metrics.unreadContactsCount} {metrics.unreadContactsCount === 1 ? 'nova' : 'novas'}
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1 leading-snug">
                  Mensagens recebidas pelo formulário do ipanema-rio
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => handleOpenSection('contacts', e)}
                className="btn-primary h-9! px-4! text-[12px]! shadow-sm cursor-pointer shrink-0 flex items-center gap-1.5"
              >
                <span>Abrir Caixa</span>
                <ArrowRight size={14} />
              </button>
            </div>

            <div
              {...contactsFeedDrag.dragProps}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 md:px-6 pb-5 flex flex-col gap-2 cursor-grab active:cursor-grabbing select-none"
            >
              {contactsData.isLoading ? (
                <div className="flex-1 flex items-center justify-center py-6">
                  <Loader2 size={22} className="animate-spin text-accent" />
                </div>
              ) : recentMessages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 py-6 opacity-60 text-center">
                  <Mail size={22} />
                  <span className="text-xs font-semibold">Nenhuma mensagem recebida ainda.</span>
                </div>
              ) : (
                recentMessages.map((msg) => {
                  const statusMeta = CONTACT_STATUS_BADGE[msg.status] || CONTACT_STATUS_BADGE.RECEIVED;
                  return (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={(e) => handleOpenSection('contacts', e, { initialSelectedId: msg.id })}
                      className="w-full text-left flex items-center justify-between gap-3 py-2.5 px-3.5 rounded-2xl bg-current/5 hover:bg-current/10 border border-current/10 transition-colors cursor-pointer shrink-0"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase shrink-0 ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[13px] font-bold truncate">{msg.fullName}</span>
                          <span className="text-[11px] opacity-65 truncate">{msg.topic} · {msg.protocol}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold opacity-55 tabular-nums shrink-0">
                        {formatShortDate(msg.createdAt)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-5 surface-glass rounded-3xl md:rounded-4xl flex flex-col overflow-hidden relative">
            <div className="flex items-start justify-between gap-3 p-5 md:p-6 pb-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-lg md:text-xl font-semibold tracking-tight leading-snug">
                  Pulso do Site
                </h2>
                <p className="text-[12.5px] md:text-[13px] opacity-75 mt-1 leading-snug">
                  Preços sincronizados e status ao vivo
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                <button
                  type="button"
                  disabled={siteConfigData.isLoading || siteConfigData.saveConfigMutation.isPending}
                  onClick={handleQuickToggleOccupancy}
                  className={`h-8 px-3 rounded-full border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 ${
                    metrics.occupancyVisible
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400 hover:bg-emerald-500/25'
                      : 'bg-amber-500/15 border-amber-500/35 text-amber-400 hover:bg-amber-500/25'
                  }`}
                  title="Alternar visibilidade da lotação ao vivo no site"
                >
                  {metrics.occupancyVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                  <span>{metrics.occupancyVisible ? 'Lotação ON' : 'Lotação OFF'}</span>
                </button>

                <button
                  type="button"
                  disabled={siteConfigData.isLoading || siteConfigData.saveConfigMutation.isPending}
                  onClick={handleQuickToggleNowPlaying}
                  className={`h-8 px-3 rounded-full border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 ${
                    metrics.nowPlayingVisible
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400 hover:bg-emerald-500/25'
                      : 'bg-white/10 border-white/20 opacity-75 hover:opacity-100'
                  }`}
                  title="Alternar exibição da música tocando agora no site"
                >
                  <Music2 size={12} />
                  <span>{metrics.nowPlayingVisible ? 'Música ON' : 'Música OFF'}</span>
                </button>
              </div>
            </div>

            <div
              {...pulseDrag.dragProps}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 md:px-6 pb-5 pt-1 flex flex-col gap-3.5 cursor-grab active:cursor-grabbing select-none"
            >
              <div className="grid grid-cols-3 gap-2.5 shrink-0">
                {pricingGroups.map((group) => {
                  const daySlot = group.slots?.find((s) => s.id === 'day');
                  const nightSlot = group.slots?.find((s) => s.id === 'night');
                  return (
                    <div
                      key={group.id}
                      className="p-3 rounded-2xl bg-current/5 border border-current/10 flex flex-col gap-1"
                    >
                      <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-70 truncate">
                        {PRICING_GROUP_LABELS[group.id] || group.id}
                      </span>
                      <span className="text-[11.5px] font-semibold opacity-80 tabular-nums">
                        Dia: <strong className="opacity-100">{formatCurrency(daySlot?.price ?? 0)}</strong>
                      </span>
                      <span className="text-[11.5px] font-semibold opacity-80 tabular-nums">
                        Noite: <strong className="opacity-100">{formatCurrency(nightSlot?.price ?? 0)}</strong>
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[11.5px] font-bold">
                    <span className="opacity-80 flex items-center gap-1.5">
                      <ImageIcon size={12} className="text-accent" /> Backdrops dos 7 Capítulos
                    </span>
                    <span className="tabular-nums opacity-70">{metrics.filledBackdrops}/7</span>
                  </div>
                  <div className="w-full h-1.5 bg-current/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all duration-500"
                      style={{ width: `${Math.min(100, (metrics.filledBackdrops / 7) * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold opacity-80 pt-1">
                  <span className="flex items-center gap-1.5">
                    <Activity size={12} className="text-emerald-400" />
                    Redes ativas: <strong className="tabular-nums">{metrics.activeSocials}/10</strong>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Sparkles size={12} className="text-amber-400" />
                    Feriados: <strong className="tabular-nums">{holidaysCount}</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </StageReveal>

      <div className="contents pointer-events-auto">
        {activeModal && (
          <MarketingSectionModal
            key={activeModal.id}
            sectionId={activeModal.id}
            originRect={activeModal.rect}
            onClose={handleCloseModal}
            rightMeta={getModalRightMeta()}
          >
            {activeModal.id === 'site' && (
              siteConfigData.isLoading ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3">
                  <Loader2 size={26} className="animate-spin text-accent" />
                  <span className="text-xs font-semibold opacity-60">Carregando CMS do site...</span>
                </div>
              ) : (
                <MarketingSiteTab
                  config={siteConfigData.config}
                  livePreview={siteConfigData.livePreview}
                  saveConfigMutation={siteConfigData.saveConfigMutation}
                  initialSubTab={activeModal.initialSubTab || 'hero'}
                />
              )
            )}

            {activeModal.id === 'spaces' && (
              siteConfigData.isLoading ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3">
                  <Loader2 size={26} className="animate-spin text-accent" />
                  <span className="text-xs font-semibold opacity-60">Carregando espaços e drinks...</span>
                </div>
              ) : (
                <MarketingSpacesTab
                  config={siteConfigData.config}
                  saveConfigMutation={siteConfigData.saveConfigMutation}
                  initialSpaceId={activeModal.initialSpaceId || 'space-1'}
                />
              )
            )}

            {activeModal.id === 'posts' && (
              <MarketingPostsTab
                postsData={postsData}
                coupons={couponsData.coupons}
                initialMode={activeModal.initialMode || 'list'}
              />
            )}

            {activeModal.id === 'coupons' && (
              <MarketingCouponsTab couponsData={couponsData} />
            )}

            {activeModal.id === 'contacts' && (
              <MarketingContactsTab
                contactsData={contactsData}
                initialSelectedId={activeModal.initialSelectedId || null}
              />
            )}
          </MarketingSectionModal>
        )}
      </div>
    </>
  );
}
