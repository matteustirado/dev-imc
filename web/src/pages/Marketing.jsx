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
  Share2,
  MapPin,
  Wine,
  Activity,
  Music2
} from 'lucide-react';
import { StageReveal } from '../components/common/StageReveal';
import { useScrollGrab } from '../hooks/useScrollGrab';
import { WorkspaceSectionMotion } from '../hooks/useSpatialMorph';
import { formatCurrency } from '../components/checkin/useCheckIn';
import {
  useMarketingSiteConfig,
  useMarketingPosts,
  useMarketingCoupons,
  useMarketingContacts
} from '../components/marketing/useMarketing';
import { MarketingQuickNav, getMarketingNavigation } from '../components/marketing/MarketingQuickNav';
import { MarketingSectionModal } from '../components/marketing/MarketingSectionModal';
import { MarketingSiteTab } from '../components/marketing/MarketingSiteTab';
import { MarketingSpacesTab } from '../components/marketing/MarketingSpacesTab';
import { MarketingProgrammingTab } from '../components/marketing/MarketingProgrammingTab';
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

  const contactsFeedDrag = useScrollGrab();
  const pulseDrag = useScrollGrab();

  const config = siteConfigData.config;
  const livePreview = siteConfigData.livePreview;

  const metrics = useMemo(() => {
    const spaces = Array.isArray(config?.spaces) ? config.spaces : [];
    const zonesCount = spaces
      .filter((s) => s.id !== 'drinks')
      .reduce((acc, s) => acc + (Array.isArray(s.zones) ? s.zones.length : 0), 0);
    const drinksSpace = spaces.find((s) => s.id === 'drinks');
    const drinksCount = Array.isArray(drinksSpace?.items) ? drinksSpace.items.length : 0;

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
    const anchor = e?.currentTarget ?? null;
    const rect = anchor?.getBoundingClientRect() ?? null;
    setActiveModal({ id, rect, ...options, motion: { anchor, openRect: rect, returnRect: rect } });
  };

  const handleCloseModal = () => setActiveModal(null);

  const handleQuickSwitch = (sectionId) => {
    if (!sectionId) {
      handleCloseModal();
      return;
    }
    setActiveModal((previous) => {
      const navigation = getMarketingNavigation(previous);
      if (!navigation?.modules.some((module) => module.id === sectionId)) return previous;
      if (previous.id === 'site') return { ...previous, initialSubTab: sectionId };
      if (previous.id === 'spaces') return { ...previous, initialSpaceId: sectionId };
      return { id: sectionId, rect: null, motion: { ...previous.motion, openRect: null } };
    });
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
  const singlePrice = livePreview?.pricing?.mode === "single";
  const singlePriceValue = pricingGroups[0]?.slots?.find(slot => slot.id === "all")?.price;
  const holidaysCount = livePreview?.pricing?.holidays?.length || 0;

  const navigation = getMarketingNavigation(activeModal, metrics.unreadContactsCount);

  const getModalRightMeta = () => {
    if (!activeModal) return null;
    if (activeModal.id === 'site') {
      return (
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Lotação Site</span>
          <span className={`text-sm font-bold tabular-nums ${metrics.occupancyVisible ? 'text-emerald-400' : 'text-amber-400'}`}>
            {metrics.occupancyVisible ? 'Visível' : 'Oculta'}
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
      <StageReveal className="workspace-dashboard workspace-marketing pointer-events-auto no-scrollbar">
        <div className="workspace-operations marketing-card-grid">
          {[
            { id: 'site', title: 'Site & Identidade', subtitle: 'Hero, redes e legal', Icon: Globe, tone: 'entrada',
              value: metrics.occupancyVisible ? 'Visível' : 'Oculta', caption: 'Lotação ao vivo',
              options: { initialSubTab: 'hero' }, actions: [
                { label: 'Redes', Icon: Share2, options: { initialSubTab: 'social' } },
                { label: 'Localização', Icon: MapPin, options: { initialSubTab: 'location' } }
              ] },
            { id: 'spaces', title: 'Espaços & Drinks', subtitle: 'Tour virtual e carta', Icon: Layers, tone: 'cash',
              value: `${metrics.zonesCount} zonas · ${metrics.drinksCount} drinks`, caption: 'Cadastrados',
              options: { initialSpaceId: 'space-1' }, actions: [
                { label: 'Zonas', Icon: Layers, options: { initialSpaceId: 'space-1' } },
                { label: 'Drinks', Icon: Wine, options: { initialSpaceId: 'drinks' } }
              ] },
            { id: 'posts', title: 'Novidades & Blog', subtitle: 'Agenda e artigos', Icon: Newspaper, tone: 'return',
              value: `${metrics.publishedPostsCount} no ar · ${metrics.draftPostsCount} rasc.`, caption: 'Publicações',
              options: { initialMode: 'list' }, actions: [{ label: 'Nova publicação', Icon: Plus, options: { initialMode: 'editor' } }] },
            { id: 'coupons', title: 'Cupons do Site', subtitle: 'Convites nominais', Icon: Ticket, tone: 'entrada',
              value: `${metrics.publishedCouponsCount} ${metrics.publishedCouponsCount === 1 ? 'ativo' : 'ativos'} · ${metrics.totalClaims} ${metrics.totalClaims === 1 ? 'emitido' : 'emitidos'}`, caption: 'No portal',
              options: {}, actions: [{ label: 'Campanhas', Icon: ArrowUpRight, options: {} }] }
          ].map(({ id, title, subtitle, Icon, tone, value, caption, options, actions }) => (
            <article key={id} data-tutorial-zone={"marketing-"+id} className="workspace-operation-card surface-glass-card marketing-overview-card">
              <button type="button" className="workspace-operation-main marketing-overview-main" onClick={(event) => handleOpenSection(id, event, options)}>
                <span className="marketing-card-heading">
                  <span className="workspace-icon" data-tone={tone}><Icon size={20} aria-hidden="true" /></span>
                  <span className="marketing-card-title"><strong>{title}</strong><small>{subtitle}</small></span>
                </span>
                <span className="marketing-card-metric"><span>{caption}</span><b>{value}</b></span>
              </button>
              <div className="workspace-card-shortcuts">
                {actions.map(({ label, Icon: ActionIcon, options: actionOptions }) => (
                  <button type="button" key={label} onClick={(event) => handleOpenSection(id, event, actionOptions)} title={label}>
                    <ActionIcon size={14} aria-hidden="true" /><span>{label}</span>
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
        <div className="marketing-overview-bottom">
          <section data-tutorial-zone="marketing-contacts" className="surface-glass marketing-overview-panel marketing-inbox-overview">
            <header className="marketing-overview-header">
              <div><h2>Contato Geral</h2><p>{metrics.unreadContactsCount === 1 ? '1 mensagem nova' : `${metrics.unreadContactsCount} mensagens novas`}</p></div>
              <button type="button" className="marketing-open-inbox" onClick={(event) => handleOpenSection('contacts', event)} aria-label="Abrir caixa de entrada">
                <span>Abrir caixa</span><ArrowRight size={16} aria-hidden="true" />
              </button>
            </header>
            <div {...contactsFeedDrag} className="marketing-contact-feed no-scrollbar">
              {contactsData.isLoading ? (
                <div className="marketing-empty"><Loader2 size={23} className="animate-spin" /></div>
              ) : recentMessages.length === 0 ? (
                <div className="marketing-empty"><Mail size={23} /><span>Nenhuma mensagem recebida.</span></div>
              ) : recentMessages.map((msg) => {
                const statusMeta = CONTACT_STATUS_BADGE[msg.status] || CONTACT_STATUS_BADGE.RECEIVED;
                return (
                  <button key={msg.id} type="button" data-grab-option className="marketing-contact-row"
                    onClick={(event) => handleOpenSection('contacts', event, { initialSelectedId: msg.id })}>
                    <span className={`marketing-contact-badge ${statusMeta.cls}`}>{statusMeta.label}</span>
                    <span className="marketing-contact-copy"><strong title={msg.fullName}>{msg.fullName}</strong><small>{msg.topic} · {msg.protocol}</small></span>
                    <time>{formatShortDate(msg.createdAt)}</time>
                  </button>
                );
              })}
            </div>
          </section>
          <section className="surface-glass marketing-overview-panel">
            <header className="marketing-overview-header"><div><h2>Pulso do Site</h2><p className="marketing-pulse-subtitle">Visibilidade e preços sincronizados</p></div><Activity size={18} aria-hidden="true" /></header>
            <div {...pulseDrag} className="marketing-pulse-feed no-scrollbar">
              <div className="marketing-pulse-controls">
                <button type="button" aria-pressed={metrics.occupancyVisible} disabled={!config || siteConfigData.saveConfigMutation.isPending} onClick={handleQuickToggleOccupancy}>
                  {metrics.occupancyVisible ? <Eye size={15} /> : <EyeOff size={15} />}<span>Lotação</span><b>{metrics.occupancyVisible ? 'ON' : 'OFF'}</b>
                </button>
                <button type="button" aria-pressed={metrics.nowPlayingVisible} disabled={!config || siteConfigData.saveConfigMutation.isPending} onClick={handleQuickToggleNowPlaying}>
                  <Music2 size={15} /><span>Música</span><b>{metrics.nowPlayingVisible ? 'ON' : 'OFF'}</b>
                </button>
              </div>
              {singlePrice ? <div className="marketing-prices"><div><strong>Preço único</strong><span>{formatCurrency(singlePriceValue)}</span></div></div> : <div className="marketing-prices" role="table" aria-label="Preços sincronizados">
                <div role="row" className="marketing-price-head"><span role="columnheader">Tarifa</span><span role="columnheader">Dia</span><span role="columnheader">Noite</span></div>
                {pricingGroups.map((group) => {
                  const daySlot = group.slots?.find((slot) => slot.id === 'day');
                  const nightSlot = group.slots?.find((slot) => slot.id === 'night');
                  return (
                    <div role="row" key={group.id}>
                      <strong role="rowheader">{PRICING_GROUP_LABELS[group.id] || group.id}</strong>
                      <span role="cell">{formatCurrency(daySlot?.price ?? 0)}</span>
                      <span role="cell">{formatCurrency(nightSlot?.price ?? 0)}</span>
                    </div>
                  );
                })}
              </div>}
              <div className="marketing-pulse-metrics">
                <span><Activity size={14} aria-hidden="true" />Redes ativas <b>{metrics.activeSocials}/10</b></span>
                <span><Sparkles size={14} aria-hidden="true" />Feriados <b>{holidaysCount}</b></span>
              </div>
            </div>
          </section>
        </div>
      </StageReveal>

      <WorkspaceSectionMotion.Provider value={activeModal?.motion ?? null}>
      <div className="workspace-module contents pointer-events-auto" data-open={Boolean(activeModal) || undefined} data-module={activeModal ? `marketing-${activeModal.id}` : undefined}>
        {activeModal && (
          <MarketingSectionModal
            key={activeModal.id}
            sectionId={activeModal.id}
            titleOverride={navigation?.modules.find((module) => module.id === navigation.selected)?.label}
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
                activeModal.initialSpaceId === 'programming' ? <MarketingProgrammingTab config={siteConfigData.config} saveConfigMutation={siteConfigData.saveConfigMutation} /> : <MarketingSpacesTab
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
      </WorkspaceSectionMotion.Provider>
      <MarketingQuickNav navigation={navigation} onSwitch={handleQuickSwitch} />
    </>
  );
}
