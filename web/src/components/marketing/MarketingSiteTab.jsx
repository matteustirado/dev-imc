import { useState, useEffect } from 'react';
import {
  Save,
  Loader2,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Sliders,
  Image as ImageIcon,
  Share2,
  MapPin,
  ShieldCheck,
  Check
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { MarketingModalHeaderActions } from './MarketingSectionModal';
import { LocalizedInput } from './LocalizedInput';
import { SiteImageField } from './SiteImageField';
import { formatCurrency } from '../checkin/useCheckIn';

const SUB_TABS = [
  { id: 'hero', label: 'Hero & Lotação', icon: Sliders },
  { id: 'media', label: 'Mídias (7 Capítulos)', icon: ImageIcon },
  { id: 'social', label: 'Redes Sociais', icon: Share2 },
  { id: 'location', label: 'Localização', icon: MapPin },
  { id: 'legal', label: 'Privacidade & Cookies', icon: ShieldCheck }
];

const CHAPTER_LABELS = [
  { key: 'inicio', label: '01 · Início' },
  { key: 'space-1', label: '02 · Espaço 01 (Saunas & Piscina)' },
  { key: 'space-2', label: '03 · Espaço 02 (Lounge & Bar)' },
  { key: 'drinks', label: '04 · Nossos Drinks' },
  { key: 'novidades', label: '05 · Novidades & Agenda' },
  { key: 'contato', label: '06 · Contato & Carreiras' },
  { key: 'como-chegar', label: '07 · Como Chegar' }
];

const SOCIAL_CATALOG = [
  { platform: 'instagram', defaultLabel: 'Instagram' },
  { platform: 'x', defaultLabel: 'X (Twitter)' },
  { platform: 'tiktok', defaultLabel: 'TikTok' },
  { platform: 'whatsapp', defaultLabel: 'WhatsApp' },
  { platform: 'threads', defaultLabel: 'Threads' },
  { platform: 'google_reviews', defaultLabel: 'Google Avaliações' },
  { platform: 'spotify', defaultLabel: 'Spotify' },
  { platform: 'youtube', defaultLabel: 'YouTube' },
  { platform: 'facebook', defaultLabel: 'Facebook' },
  { platform: 'website', defaultLabel: 'Website' }
];

const PRICING_GROUP_LABELS = {
  mon_wed: 'Segunda a Quarta',
  thu_sun: 'Quinta a Domingo',
  holidays: 'Feriados'
};

const MAP_VARIANT_OPTIONS = [
  { id: 'auto', label: 'Automático' },
  { id: 'day-clear', label: 'Dia Sol' },
  { id: 'day-rain', label: 'Dia Chuva' },
  { id: 'day-cold', label: 'Dia Frio' },
  { id: 'night-clear', label: 'Noite Limpa' },
  { id: 'night-rain', label: 'Noite Chuva' },
  { id: 'night-cold', label: 'Noite Fria' }
];

function mergeSocialCatalog(existingLinks = []) {
  const byPlatform = new Map(
    (Array.isArray(existingLinks) ? existingLinks : []).map((item) => [item.platform, item])
  );
  return SOCIAL_CATALOG.map((cat) => {
    const existing = byPlatform.get(cat.platform);
    return {
      id: existing?.id || `soc_${cat.platform}`,
      platform: cat.platform,
      url: existing?.url || '',
      enabled: existing ? existing.enabled !== false : false,
      label: existing?.label || { pt: cat.defaultLabel, en: cat.defaultLabel, es: cat.defaultLabel }
    };
  });
}

export function MarketingSiteTab({ config, livePreview, saveConfigMutation, initialSubTab = 'hero' }) {
  const [subTab, setSubTab] = useState(initialSubTab);
  const [draft, setDraft] = useState(null);
  const [savedNotice, setSavedNotice] = useState('');
  const [saveError, setSaveError] = useState('');

  const tabsDrag = useDragToScroll('x');
  const contentDrag = useDragToScroll('y');

  useEffect(() => {
    setSubTab(initialSubTab || 'hero');
  }, [initialSubTab]);

  useEffect(() => {
    if (!config) return;
    setDraft({
      occupancyVisible: Boolean(config.occupancyVisible),
      nowPlayingVisible: Boolean(config.nowPlayingVisible),
      heroSlides: Array.isArray(config.heroSlides) ? config.heroSlides : [],
      media: {
        posterUrl: config.media?.posterUrl || '',
        actBackdrops: { ...(config.media?.actBackdrops || {}) }
      },
      socialLinks: mergeSocialCatalog(config.socialLinks),
      location: { ...(config.location || {}) },
      legal: {
        privacyPolicy: {
          ...(config.legal?.privacyPolicy || {}),
          sections: Array.isArray(config.legal?.privacyPolicy?.sections)
            ? config.legal.privacyPolicy.sections
            : []
        }
      }
    });
  }, [config]);

  if (!draft) return null;

  const handleSave = () => {
    setSaveError('');
    setSavedNotice('');

    const activeSocials = draft.socialLinks.filter((s) => s.url.trim());

    saveConfigMutation.mutate(
      {
        occupancyVisible: draft.occupancyVisible,
        nowPlayingVisible: draft.nowPlayingVisible,
        heroSlides: draft.heroSlides,
        media: draft.media,
        socialLinks: activeSocials,
        location: draft.location,
        legal: draft.legal
      },
      {
        onSuccess: () => {
          setSavedNotice('Configurações do site publicadas com sucesso.');
          setTimeout(() => setSavedNotice(''), 3500);
        },
        onError: (err) => {
          setSaveError(err.response?.data?.error || 'Erro ao salvar configurações do site.');
        }
      }
    );
  };

  const addHeroSlide = () => {
    setDraft((prev) => ({
      ...prev,
      heroSlides: [
        ...prev.heroSlides,
        { id: `slide-${Date.now()}`, text: { pt: '', en: '', es: '' } }
      ]
    }));
  };

  const updateHeroSlide = (idx, nextLocalized) => {
    setDraft((prev) => ({
      ...prev,
      heroSlides: prev.heroSlides.map((s, i) => (i === idx ? { ...s, text: nextLocalized } : s))
    }));
  };

  const removeHeroSlide = (idx) => {
    setDraft((prev) => ({
      ...prev,
      heroSlides: prev.heroSlides.filter((_, i) => i !== idx)
    }));
  };

  const updateLegalField = (field, value) => {
    setDraft((prev) => ({
      ...prev,
      legal: {
        privacyPolicy: {
          ...prev.legal.privacyPolicy,
          [field]: value
        }
      }
    }));
  };

  const addLegalSection = () => {
    const sections = draft.legal.privacyPolicy.sections || [];
    updateLegalField('sections', [
      ...sections,
      {
        id: `sec-${Date.now()}`,
        heading: { pt: '', en: '', es: '' },
        body: { pt: '', en: '', es: '' },
        bullets: []
      }
    ]);
  };

  const updateLegalSection = (idx, patch) => {
    const sections = draft.legal.privacyPolicy.sections || [];
    updateLegalField(
      'sections',
      sections.map((sec, i) => (i === idx ? { ...sec, ...patch } : sec))
    );
  };

  const removeLegalSection = (idx) => {
    const sections = draft.legal.privacyPolicy.sections || [];
    updateLegalField(
      'sections',
      sections.filter((_, i) => i !== idx)
    );
  };

  const pricingGroups = livePreview?.pricing?.groups || [];
  const holidayDates = livePreview?.pricing?.holidays || [];

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-5">
      <MarketingModalHeaderActions>
        <button
          type="button"
          disabled={saveConfigMutation.isPending}
          onClick={handleSave}
          className="btn-primary h-10! px-4! rounded-xl! shadow-md text-[13px]! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {saveConfigMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          <span>Publicar Alterações</span>
        </button>
      </MarketingModalHeaderActions>

      <div className="bg-solid-panel border border-solid-border-strong rounded-3xl p-3 shrink-0 shadow-sm">
        <div
          {...tabsDrag.dragProps}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 cursor-grab active:cursor-grabbing"
        >
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`h-10 px-4 rounded-xl text-[13px] font-bold flex items-center gap-2 shrink-0 border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-md'
                    : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)! hover:border-(--color-ink)!'
                }`}
              >
                <Icon size={15} strokeWidth={isActive ? 2.5 : 2} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {saveError && (
        <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {saveError}
        </div>
      )}

      {savedNotice && (
        <div className="px-4 py-3 rounded-2xl bg-success-soft border border-success/30 text-success text-xs font-bold flex items-center gap-2 shrink-0">
          <Check size={14} />
          <span>{savedNotice}</span>
        </div>
      )}

      <div
        {...contentDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 pb-12 flex flex-col gap-6 cursor-grab active:cursor-grabbing"
      >

        {subTab === 'hero' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-ink">Lotação ao Vivo no Site</h3>
                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                      Controla a exibição do contador público, o mínimo programado e a chave para forçar exibição.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, occupancyVisible: !prev.occupancyVisible }))}
                    className={`h-10 px-4 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors shrink-0 ${
                      draft.occupancyVisible
                        ? 'bg-success-soft border-success/40 text-success'
                        : 'bg-solid-panel border-solid-border-strong text-ink-muted'
                    }`}
                  >
                    {draft.occupancyVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                    <span>{draft.occupancyVisible ? 'Visível' : 'Oculto'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-bold text-ink-muted">Mínimo programado</label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={draft.location?.occupancyMinThreshold ?? 10}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(500, parseInt(e.target.value || '0', 10) || 0));
                        setDraft((prev) => ({
                          ...prev,
                          location: { ...prev.location, occupancyMinThreshold: val }
                        }));
                      }}
                      className="pos-input h-10! px-3.5! rounded-xl! text-xs! font-bold tabular-nums"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-bold text-ink-muted">Exibir abaixo do mínimo</label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          location: {
                            ...prev.location,
                            occupancyForceShow: !prev.location?.occupancyForceShow
                          }
                        }))
                      }
                      className={`h-10 px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                        draft.location?.occupancyForceShow
                          ? 'bg-accent-soft border-accent/40 text-accent'
                          : 'bg-solid-panel border-solid-border-strong text-ink-muted'
                      }`}
                    >
                      <span>{draft.location?.occupancyForceShow ? 'Forçado (Sempre exibir)' : 'Automático (Respeitar mínimo)'}</span>
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink-muted">Presentes agora no Vórtice</span>
                  <span className="text-base font-black text-accent tabular-nums">
                    {livePreview?.occupancyCount ?? 0} clientes
                  </span>
                </div>

                <div className="pt-4 border-t border-solid-border flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-ink">Card &ldquo;Tocando Agora&rdquo; no Site</h4>
                    <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
                      Exibe no site público a música atual do Modo DJ (apenas capa, título e artista, quando o telão estiver online).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, nowPlayingVisible: !prev.nowPlayingVisible }))}
                    className={`h-9 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                      draft.nowPlayingVisible
                        ? 'bg-success-soft border-success/40 text-success'
                        : 'bg-solid-panel border-solid-border-strong text-ink-muted'
                    }`}
                  >
                    {draft.nowPlayingVisible ? <Eye size={13} /> : <EyeOff size={13} />}
                    <span>{draft.nowPlayingVisible ? 'Visível' : 'Oculto'}</span>
                  </button>
                </div>
              </div>

              <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4 shadow-sm">
                <div>
                  <h3 className="text-sm font-bold text-ink">Tabela de Preços & Feriados (Automática)</h3>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                    Sincronizada diretamente da seção Sistemas do Vórtice.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {pricingGroups.map((group) => {
                    const daySlot = group.slots?.find((s) => s.id === 'day');
                    const nightSlot = group.slots?.find((s) => s.id === 'night');
                    return (
                      <div key={group.id} className="p-3 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-1.5 text-[11px]">
                        <strong className="text-ink truncate">{PRICING_GROUP_LABELS[group.id] || group.id}</strong>
                        <span className="text-ink-muted tabular-nums">Dia: <b className="text-ink">{formatCurrency(daySlot?.price ?? 0)}</b></span>
                        <span className="text-ink-muted tabular-nums">Noite: <b className="text-ink">{formatCurrency(nightSlot?.price ?? 0)}</b></span>
                      </div>
                    );
                  })}
                </div>
                <span className="text-xs font-semibold text-ink-muted">
                  Feriados ativos no calendário: <strong className="text-ink tabular-nums">{holidayDates.length}</strong>
                  {holidayDates.length > 0 ? ` (${holidayDates.slice(0, 4).join(', ')}${holidayDates.length > 4 ? '...' : ''})` : ''}
                </span>
              </div>
            </div>

            <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
              <div className="flex items-center justify-between gap-4 border-b border-solid-border pb-4">
                <div>
                  <h3 className="text-sm font-bold text-ink">Frases Rotativas do Hero (Início)</h3>
                  <p className="text-xs text-ink-muted mt-1">
                    Escreva em Português e confira a tradução automática em EN e ES.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addHeroSlide}
                  className="btn-secondary h-9! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus size={14} /> Adicionar Frase
                </button>
              </div>

              <div className="flex flex-col gap-4">
                {draft.heroSlides.map((slide, idx) => (
                  <div key={slide.id} className="p-5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
                        Slide #{idx + 1}
                      </span>
                      {draft.heroSlides.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeHeroSlide(idx)}
                          className="text-xs font-bold text-danger hover:underline flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 size={13} /> Remover
                        </button>
                      )}
                    </div>
                    <LocalizedInput
                      value={slide.text}
                      onChange={(val) => updateHeroSlide(idx, val)}
                      placeholder="Ex: Sauna, cruising bar e boate na Rua Farme de Amoedo..."
                    />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {subTab === 'media' && (
          <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-6 shadow-sm">
            <div className="border-b border-solid-border pb-4">
              <h3 className="text-sm font-bold text-ink">Pôster Global & Backdrops dos 7 Capítulos</h3>
              <p className="text-xs text-ink-muted mt-1">
                Todas as imagens enviadas são convertidas automaticamente para WebP otimizado no Cloudflare R2.
              </p>
            </div>

            <SiteImageField
              label="Pôster de Fallback do Palco (posterUrl)"
              value={draft.media.posterUrl}
              onChange={(url) =>
                setDraft((prev) => ({ ...prev, media: { ...prev.media, posterUrl: url } }))
              }
              hint="Usado quando o vídeo principal não carrega ou em telas reduzidas."
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t border-solid-border">
              {CHAPTER_LABELS.map((chapter) => (
                <SiteImageField
                  key={chapter.key}
                  label={chapter.label}
                  value={draft.media.actBackdrops[chapter.key] || ''}
                  onChange={(url) =>
                    setDraft((prev) => ({
                      ...prev,
                      media: {
                        ...prev.media,
                        actBackdrops: {
                          ...prev.media.actBackdrops,
                          [chapter.key]: url
                        }
                      }
                    }))
                  }
                />
              ))}
            </div>
          </div>
        )}

        {subTab === 'social' && (
          <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
            <div className="border-b border-solid-border pb-4">
              <h3 className="text-sm font-bold text-ink">Redes Sociais & Canais (10 Plataformas)</h3>
              <p className="text-xs text-ink-muted mt-1">
                O site exibe apenas as plataformas ativadas com URL https:// válida preenchida.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {draft.socialLinks.map((soc, idx) => (
                <div key={soc.platform} className="p-5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <strong className="text-xs font-black uppercase tracking-wider text-ink">
                      {soc.platform.replace('_', ' ')}
                    </strong>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          socialLinks: prev.socialLinks.map((item, i) =>
                            i === idx ? { ...item, enabled: !item.enabled } : item
                          )
                        }))
                      }
                      className={`h-8 px-3.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                        soc.enabled
                          ? 'bg-success-soft border-success/40 text-success'
                          : 'bg-solid-card border-solid-border-strong text-ink-muted'
                      }`}
                    >
                      {soc.enabled ? 'Ativo' : 'Oculto'}
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted">URL de Destino</label>
                    <input
                      type="url"
                      value={soc.url}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          socialLinks: prev.socialLinks.map((item, i) =>
                            i === idx ? { ...item, url: e.target.value } : item
                          )
                        }))
                      }
                      placeholder="https://..."
                      className="pos-input h-10! px-3.5! text-xs! font-semibold"
                    />
                  </div>

                  <LocalizedInput
                    label="Rótulo exibido"
                    value={soc.label}
                    onChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        socialLinks: prev.socialLinks.map((item, i) =>
                          i === idx ? { ...item, label: val } : item
                        )
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {subTab === 'location' && (
          <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-6 shadow-sm">
            <div className="border-b border-solid-border pb-4">
              <h3 className="text-sm font-bold text-ink">Como Chegar & Informações de Localização</h3>
              <p className="text-xs text-ink-muted mt-1">
                Textos exibidos no capítulo de localização e links diretos de GPS.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <LocalizedInput
                label="Sobretítulo (Eyebrow)"
                value={draft.location.eyebrow}
                onChange={(val) => setDraft((prev) => ({ ...prev, location: { ...prev.location, eyebrow: val } }))}
              />
              <LocalizedInput
                label="Título Principal"
                value={draft.location.title}
                onChange={(val) => setDraft((prev) => ({ ...prev, location: { ...prev.location, title: val } }))}
              />
              <LocalizedInput
                label="Endereço Curto"
                value={draft.location.shortAddress}
                onChange={(val) => setDraft((prev) => ({ ...prev, location: { ...prev.location, shortAddress: val } }))}
              />
              <LocalizedInput
                label="Endereço Completo"
                value={draft.location.address}
                onChange={(val) => setDraft((prev) => ({ ...prev, location: { ...prev.location, address: val } }))}
              />
              <LocalizedInput
                label="Horário de Funcionamento"
                value={draft.location.hours}
                onChange={(val) => setDraft((prev) => ({ ...prev, location: { ...prev.location, hours: val } }))}
              />
              <LocalizedInput
                label="Aviso +18 / Documento"
                value={draft.location.adultNotice}
                onChange={(val) => setDraft((prev) => ({ ...prev, location: { ...prev.location, adultNotice: val } }))}
              />
            </div>

            <LocalizedInput
              label="Nota do Bairro / Referência"
              multiline
              rows={3}
              value={draft.location.neighborhoodNote}
              onChange={(val) => setDraft((prev) => ({ ...prev, location: { ...prev.location, neighborhoodNote: val } }))}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t border-solid-border">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-ink">Link Google Maps</label>
                <input
                  type="url"
                  value={draft.location.mapsUrl || ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, location: { ...prev.location, mapsUrl: e.target.value } }))}
                  placeholder="https://maps.google.com/..."
                  className="pos-input h-11! px-4! rounded-xl! text-[13px]! font-semibold"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-ink">Link Waze</label>
                <input
                  type="url"
                  value={draft.location.wazeUrl || ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, location: { ...prev.location, wazeUrl: e.target.value } }))}
                  placeholder="https://waze.com/ul?..."
                  className="pos-input h-11! px-4! rounded-xl! text-[13px]! font-semibold"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-solid-border flex flex-col gap-3">
              <div>
                <h4 className="text-xs font-bold text-ink">Versão do Mapa no Site (Teste / Override)</h4>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Por padrão o mapa segue o horário e clima real do Rio. Selecione uma versão fixa para testes ou campanhas.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {MAP_VARIANT_OPTIONS.map((opt) => {
                  const selected = (draft.location?.mapVariant || 'auto') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          location: { ...prev.location, mapVariant: opt.id }
                        }))
                      }
                      className={`h-10 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        selected
                          ? 'bg-accent text-white border-accent shadow-sm'
                          : 'bg-solid-panel border-solid-border-strong text-ink-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {subTab === 'legal' && (
          <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-6 shadow-sm">
            <div className="border-b border-solid-border pb-4">
              <h3 className="text-sm font-bold text-ink">Política de Privacidade e Cookies (Modal +18)</h3>
              <p className="text-xs text-ink-muted mt-1">
                Texto legal exibido na barreira +18 e nas configurações de privacidade do site.
              </p>
            </div>

            <LocalizedInput
              label="Título da Política"
              value={draft.legal.privacyPolicy.title}
              onChange={(val) => updateLegalField('title', val)}
            />

            <LocalizedInput
              label="Introdução"
              multiline
              rows={3}
              value={draft.legal.privacyPolicy.intro}
              onChange={(val) => updateLegalField('intro', val)}
            />

            <div className="flex flex-col gap-4 pt-2 border-t border-solid-border">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Seções ({draft.legal.privacyPolicy.sections?.length || 0})
                </span>
                <button
                  type="button"
                  onClick={addLegalSection}
                  className="btn-secondary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={13} /> Nova Seção
                </button>
              </div>

              {(draft.legal.privacyPolicy.sections || []).map((sec, idx) => (
                <div key={sec.id || idx} className="p-5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-accent uppercase tracking-wider">
                      Seção #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeLegalSection(idx)}
                      className="text-xs font-bold text-danger hover:underline flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 size={13} /> Remover
                    </button>
                  </div>
                  <LocalizedInput
                    label="Título da Seção"
                    value={sec.heading}
                    onChange={(val) => updateLegalSection(idx, { heading: val })}
                  />
                  <LocalizedInput
                    label="Conteúdo"
                    multiline
                    rows={3}
                    value={sec.body}
                    onChange={(val) => updateLegalSection(idx, { body: val })}
                  />
                </div>
              ))}
            </div>

            <LocalizedInput
              label="Nota de Rodapé (LGPD)"
              multiline
              rows={2}
              value={draft.legal.privacyPolicy.footerNote}
              onChange={(val) => updateLegalField('footerNote', val)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
