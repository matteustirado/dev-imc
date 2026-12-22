import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Edit2,
  Trash2,
  ArrowLeft,
  Save,
  Loader2,
  Check,
  ChevronUp,
  ChevronDown,
  Newspaper,
  Type,
  AlignLeft,
  Image as ImageIcon,
  Images,
  List,
  Quote,
  Info,
  LayoutGrid,
  ExternalLink,
  Minus,
  Ticket,
  Search,
  X
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { MarketingModalHeaderActions } from './MarketingSectionModal';
import { LocalizedInput } from './LocalizedInput';
import { GlassDatePicker } from '../common/GlassDatePicker';
import { SiteImageField } from './SiteImageField';

const EMPTY_LOCALIZED = { pt: '', en: '', es: '' };

const CATEGORY_OPTIONS = [
  { value: 'EVENTOS', label: 'Eventos' },
  { value: 'NOVIDADES', label: 'Novidades' },
  { value: 'GUIA', label: 'Guia' }
];

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Rascunho', badge: 'bg-solid-panel text-ink-muted border-solid-border-strong' },
  { value: 'PUBLISHED', label: 'Publicado', badge: 'bg-success-soft text-success border-success/30' },
  { value: 'ARCHIVED', label: 'Arquivado', badge: 'bg-warning-soft text-warning border-warning/30' }
];

const BLOCK_TYPES = [
  { type: 'heading', label: 'Título', icon: Type },
  { type: 'paragraph', label: 'Parágrafo', icon: AlignLeft },
  { type: 'image', label: 'Imagem', icon: ImageIcon },
  { type: 'gallery', label: 'Galeria (até 3)', compactLabel: 'Galeria', icon: Images },
  { type: 'list', label: 'Lista', icon: List },
  { type: 'quote', label: 'Citação', icon: Quote },
  { type: 'callout', label: 'Destaque', icon: Info },
  { type: 'info_grid', label: 'Grade Info', compactLabel: 'Grade', icon: LayoutGrid },
  { type: 'button', label: 'Botão Link', compactLabel: 'Link', icon: ExternalLink },
  { type: 'divider', label: 'Divisor', icon: Minus }
];

function EditorialBlockPicker({ onSelect }) {
  const trigger = useRef(null);
  const menu = useRef(null);
  const [position, setPosition] = useState(null);
  const locate = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const openAbove = below < 350 && above > below;
    setPosition({
      left: rect.left, width: rect.width,
      top: openAbove ? undefined : rect.bottom + 5,
      bottom: openAbove ? window.innerHeight - rect.top + 5 : undefined,
      maxHeight: Math.min(360, Math.max(90, (openAbove ? above : below) - 5))
    });
  };
  useEffect(() => {
    if (!position) return;
    const outside = (event) => {
      if (!menu.current?.contains(event.target) && !trigger.current?.contains(event.target)) setPosition(null);
    };
    const close = () => setPosition(null);
    const onScroll = (event) => { if (!menu.current?.contains(event.target)) close(); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', close);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', close);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [Boolean(position)]);
  return (
    <>
      <button type="button" ref={trigger} className="marketing-editor-select marketing-editor-trigger pos-input"
        aria-expanded={Boolean(position)} aria-haspopup="true" onClick={() => position ? setPosition(null) : locate()}>
        <span>Adicionar bloco</span><ChevronDown size={16} />
      </button>
      {position && createPortal(
        <div ref={menu} className="marketing-editor-popover no-scrollbar" style={position} aria-label="Tipos de bloco editorial">
          {BLOCK_TYPES.map(({ type, label, icon: Icon }) => (
            <button type="button" key={type} onClick={() => { onSelect(type); setPosition(null); trigger.current?.focus(); }}>
              <Icon size={14} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  );
}

function createEmptyBlock(type) {
  switch (type) {
    case 'heading':
      return { type: 'heading', level: 2, text: { ...EMPTY_LOCALIZED } };
    case 'paragraph':
      return { type: 'paragraph', text: { ...EMPTY_LOCALIZED } };
    case 'image':
      return { type: 'image', url: '', alt: { ...EMPTY_LOCALIZED }, caption: { ...EMPTY_LOCALIZED } };
    case 'gallery':
      return {
        type: 'gallery',
        items: [{ url: '', alt: { ...EMPTY_LOCALIZED }, caption: { ...EMPTY_LOCALIZED } }]
      };
    case 'list':
      return { type: 'list', ordered: false, items: [{ ...EMPTY_LOCALIZED }] };
    case 'quote':
      return { type: 'quote', text: { ...EMPTY_LOCALIZED }, author: { ...EMPTY_LOCALIZED } };
    case 'callout':
      return { type: 'callout', tone: 'gold', title: { ...EMPTY_LOCALIZED }, text: { ...EMPTY_LOCALIZED } };
    case 'info_grid':
      return {
        type: 'info_grid',
        items: [{ label: { ...EMPTY_LOCALIZED }, value: { ...EMPTY_LOCALIZED } }]
      };
    case 'button':
      return { type: 'button', variant: 'gold', label: { ...EMPTY_LOCALIZED }, url: '' };
    case 'divider':
      return { type: 'divider' };
    default:
      return { type: 'paragraph', text: { ...EMPTY_LOCALIZED } };
  }
}

function createInitialPostForm() {
  return {
    id: null,
    slug: '',
    category: 'NOVIDADES',
    status: 'DRAFT',
    title: { ...EMPTY_LOCALIZED },
    excerpt: { ...EMPTY_LOCALIZED },
    coverImageUrl: '',
    coverImageAlt: { ...EMPTY_LOCALIZED },
    blocks: [createEmptyBlock('paragraph')],
    ctaCampaignId: '',
    ctaLabel: {
      pt: 'Garantir convite',
      en: 'Claim invite',
      es: 'Solicitar invitación'
    },
    publishedAt: ''
  };
}

function toDatetimeLocalValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatPostDate(iso) {
  if (!iso) return 'Sem data';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function MarketingPostsTab({ postsData, coupons = [], initialMode = 'list' }) {
  const { posts, counts, isLoading, savePostMutation, deletePostMutation } = postsData;

  const [mode, setMode] = useState(initialMode);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [form, setForm] = useState(createInitialPostForm);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [postToDelete, setPostToDelete] = useState(null);

  const filterBarDrag = useDragToScroll('x');
  const listDrag = useDragToScroll('y');
  const editorDrag = useDragToScroll('y');

  useEffect(() => {
    if (initialMode === 'editor') {
      setForm(createInitialPostForm());
      setMode('editor');
    } else {
      setMode('list');
    }
  }, [initialMode]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (!compact && statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (!q) return true;
      const haystack = `${p.title?.pt || ''} ${p.slug || ''} ${p.category || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [posts, statusFilter, categoryFilter, searchQuery, compact]);

  const handleCreateNew = () => {
    setForm(createInitialPostForm());
    setError('');
    setFeedback('');
    setMode('editor');
  };

  const handleEditPost = (post) => {
    setForm({
      id: post.id,
      slug: post.slug || '',
      category: post.category || 'NOVIDADES',
      status: post.status || 'DRAFT',
      title: post.title || { ...EMPTY_LOCALIZED },
      excerpt: post.excerpt || { ...EMPTY_LOCALIZED },
      coverImageUrl: post.coverImageUrl || '',
      coverImageAlt: post.coverImageAlt || { ...EMPTY_LOCALIZED },
      blocks: Array.isArray(post.blocks) && post.blocks.length > 0
        ? JSON.parse(JSON.stringify(post.blocks))
        : [createEmptyBlock('paragraph')],
      ctaCampaignId: post.ctaCampaignId || '',
      ctaLabel: post.ctaLabel?.pt
        ? post.ctaLabel
        : { pt: 'Garantir convite', en: 'Claim invite', es: 'Solicitar invitación' },
      publishedAt: toDatetimeLocalValue(post.publishedAt)
    });
    setError('');
    setFeedback('');
    setMode('editor');
  };

  const handleSave = () => {
    setError('');
    setFeedback('');

    if (!form.title?.pt?.trim()) {
      setError('O título em português da publicação é obrigatório.');
      return;
    }

    const payload = {
      id: form.id || undefined,
      slug: form.slug.trim() || undefined,
      category: form.category,
      status: form.status,
      title: form.title,
      excerpt: form.excerpt,
      coverImageUrl: form.coverImageUrl || null,
      coverImageAlt: form.coverImageAlt,
      blocks: form.blocks,
      ctaCampaignId: form.ctaCampaignId || null,
      ctaLabel: form.ctaCampaignId ? form.ctaLabel : null,
      publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : undefined
    };

    savePostMutation.mutate(payload, {
      onSuccess: () => {
        setFeedback('Publicação salva com sucesso.');
        setMode('list');
        setTimeout(() => setFeedback(''), 3500);
      },
      onError: (err) => {
        setError(err.response?.data?.error || 'Erro ao salvar publicação.');
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!postToDelete) return;
    deletePostMutation.mutate(postToDelete.id, {
      onSuccess: () => {
        setPostToDelete(null);
        setFeedback('Publicação removida.');
        setTimeout(() => setFeedback(''), 3000);
      },
      onError: (err) => {
        setError(err.response?.data?.error || 'Erro ao excluir publicação.');
        setPostToDelete(null);
      }
    });
  };

  const addBlock = (type) => {
    setForm((prev) => ({
      ...prev,
      blocks: [...prev.blocks, createEmptyBlock(type)]
    }));
  };

  const updateBlock = (index, updater) => {
    setForm((prev) => ({
      ...prev,
      blocks: prev.blocks.map((block, i) => (i === index ? updater(block) : block))
    }));
  };

  const moveBlock = (index, delta) => {
    setForm((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.blocks.length) return prev;
      const next = [...prev.blocks];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, blocks: next };
    });
  };

  const removeBlock = (index) => {
    setForm((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((_, i) => i !== index)
    }));
  };

  if (mode === 'editor') {
    const activeSiteCoupons = coupons.filter((c) => c.isActive);

    return (
      <div className="marketing-tab flex-1 flex flex-col min-h-0 gap-5">
        <MarketingModalHeaderActions>
          <button
            type="button"
            onClick={() => setMode('list')}
            className="btn-secondary h-10! px-4! rounded-xl! shadow-sm text-[13px]! font-bold flex items-center gap-2 cursor-pointer bg-solid-card! border-solid-border-strong! whitespace-nowrap"
          >
            <ArrowLeft size={15} />
            <span>Voltar</span>
          </button>
          <button
            type="button"
            disabled={savePostMutation.isPending}
            onClick={handleSave}
            className="marketing-floating-save btn-primary h-10! px-4! rounded-xl! shadow-md text-[13px]! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {savePostMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>Salvar Publicação</span>
          </button>
        </MarketingModalHeaderActions>

        {error && (
          <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
            {error}
          </div>
        )}

        <div
          {...editorDrag.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 pb-12 flex flex-col gap-6 cursor-grab active:cursor-grabbing"
        >
          <div className="marketing-content-card surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
            <h3 className="text-sm font-bold text-ink border-b border-solid-border pb-4">
              {form.id ? 'Editar Publicação' : 'Nova Publicação'} · Informações Principais & Capa
            </h3>

            <LocalizedInput
              label="Título da Publicação"
              required
              value={form.title}
              onChange={(val) => setForm((prev) => ({ ...prev, title: val }))}
              placeholder="Ex: Festa Especial de Verão em Ipanema"
            />

            <div className="marketing-publication-fields grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.1fr_1.9fr] gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-ink">Categoria</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                  className="pos-input h-11! px-3.5! rounded-xl! text-[13px]! font-bold"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-ink">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
                  className="pos-input h-11! px-3.5! rounded-xl! text-[13px]! font-bold"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-ink">Slug (URL opcional)</label>
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') }))}
                  placeholder="gerado-automaticamente"
                  className="pos-input h-11! px-3.5! rounded-xl! text-xs! font-mono"
                />
              </div>

              <div className="marketing-publication-date">
                <GlassDatePicker label="Data da publicação" value={form.publishedAt.split('T')[0]}
                  onChange={(value) => setForm((prev) => ({ ...prev, publishedAt: value ? value + 'T' + (prev.publishedAt.split('T')[1] || '00:00') : '' }))} />
                <label className="marketing-publication-hour">
                  <span>Hora</span>
                  <input type="time" value={form.publishedAt.split('T')[1] || ''} disabled={!form.publishedAt}
                    onChange={(event) => setForm((prev) => ({ ...prev, publishedAt: prev.publishedAt.split('T')[0] + 'T' + (event.target.value || '00:00') }))}
                    className="pos-input tabular-nums" />
                </label>
              </div>
            </div>

            <LocalizedInput
              label="Resumo / Chamada no Feed"
              multiline
              rows={2}
              value={form.excerpt}
              onChange={(val) => setForm((prev) => ({ ...prev, excerpt: val }))}
            />

            <SiteImageField
              label="Imagem de Capa"
              value={form.coverImageUrl}
              onChange={(url) => setForm((prev) => ({ ...prev, coverImageUrl: url }))}
            />

            <LocalizedInput
              label="Texto Alternativo da Capa"
              value={form.coverImageAlt}
              onChange={(val) => setForm((prev) => ({ ...prev, coverImageAlt: val }))}
            />
          </div>

          <div className="marketing-content-card surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-solid-border pb-4">
              <Ticket size={16} className="text-accent" />
              <h3 className="text-sm font-bold text-ink">Campanha de Cupom Vinculada (Opcional)</h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-ink">Campanha de Convite</label>
                <select
                  value={form.ctaCampaignId}
                  onChange={(e) => setForm((prev) => ({ ...prev, ctaCampaignId: e.target.value }))}
                  className="pos-input h-11! px-3.5! rounded-xl! text-[13px]! font-bold"
                >
                  <option value="">Sem banner de convite</option>
                  {activeSiteCoupons.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name || c.code} {c.publishOnSite ? '(Publicado no site)' : '(Ainda não publicado)'}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-ink-muted leading-relaxed">
                  O banner aparece no rodapé do artigo apenas quando a campanha estiver ativa e publicada na seção Cupons do Site.
                </span>
              </div>

              {form.ctaCampaignId && (
                <LocalizedInput
                  label="Texto do Botão do Banner"
                  value={form.ctaLabel}
                  onChange={(val) => setForm((prev) => ({ ...prev, ctaLabel: val }))}
                />
              )}
            </div>
          </div>

          <div className="marketing-content-card surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
            <div className="flex flex-col gap-3 border-b border-solid-border pb-4">
              <h3 className="text-sm font-bold text-ink">
                Blocos Editoriais ({form.blocks.length})
              </h3>
            </div>
            <div className="marketing-editor-tools">
              <EditorialBlockPicker onSelect={addBlock} />
              <div className="marketing-editor-buttons">
                {BLOCK_TYPES.map((bt) => {
                  const Icon = bt.icon;
                  return (
                    <button
                      key={bt.type}
                      type="button"
                      onClick={() => addBlock(bt.type)} title={bt.label} aria-label={bt.label}
                      className="h-9 px-3 rounded-xl bg-solid-panel border border-solid-border-strong hover:border-(--color-ink)! text-xs font-bold text-ink flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Icon size={13} className="text-accent" />
                      <span>{bt.compactLabel || bt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {form.blocks.length === 0 ? (
              <div className="py-10 text-center text-xs font-semibold text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
                Adicione blocos acima para compor o conteúdo da publicação.
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {form.blocks.map((block, idx) => {
                  const meta = BLOCK_TYPES.find((b) => b.type === block.type);
                  return (
                    <div key={idx} className="p-5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-black uppercase tracking-wider text-accent">
                          #{idx + 1} · {meta?.label || block.type}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBlock(idx, -1)}
                            className="w-8 h-8 rounded-xl bg-solid-card border border-solid-border text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer disabled:opacity-30"
                            title="Mover para cima"
                          >
                            <ChevronUp size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === form.blocks.length - 1}
                            onClick={() => moveBlock(idx, 1)}
                            className="w-8 h-8 rounded-xl bg-solid-card border border-solid-border text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer disabled:opacity-30"
                            title="Mover para baixo"
                          >
                            <ChevronDown size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBlock(idx)}
                            className="w-8 h-8 rounded-xl bg-solid-card border border-solid-border text-danger hover:bg-danger hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                            title="Remover bloco"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {block.type === 'heading' && (
                        <div className="flex flex-col gap-3.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-ink-muted">Nível:</span>
                            {[2, 3].map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => updateBlock(idx, (b) => ({ ...b, level: lvl }))}
                                className={`h-8 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                  block.level === lvl
                                    ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                                    : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)!'
                                }`}
                              >
                                H{lvl}
                              </button>
                            ))}
                          </div>
                          <LocalizedInput
                            label="Texto do Título"
                            value={block.text}
                            onChange={(val) => updateBlock(idx, (b) => ({ ...b, text: val }))}
                          />
                        </div>
                      )}

                      {block.type === 'paragraph' && (
                        <LocalizedInput
                          label="Parágrafo"
                          multiline
                          rows={3}
                          value={block.text}
                          onChange={(val) => updateBlock(idx, (b) => ({ ...b, text: val }))}
                        />
                      )}

                      {block.type === 'image' && (
                        <div className="flex flex-col gap-4">
                          <SiteImageField
                            label="Imagem"
                            value={block.url}
                            onChange={(url) => updateBlock(idx, (b) => ({ ...b, url }))}
                          />
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <LocalizedInput
                              label="Texto Alternativo (Alt)"
                              value={block.alt}
                              onChange={(val) => updateBlock(idx, (b) => ({ ...b, alt: val }))}
                            />
                            <LocalizedInput
                              label="Legenda (Opcional)"
                              value={block.caption}
                              onChange={(val) => updateBlock(idx, (b) => ({ ...b, caption: val }))}
                            />
                          </div>
                        </div>
                      )}

                      {block.type === 'gallery' && (
                        <div className="flex flex-col gap-3.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-ink-muted">
                              Fotos da Galeria ({(block.items || []).length}/3)
                            </span>
                            {(block.items || []).length < 3 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(idx, (b) => ({
                                    ...b,
                                    items: [
                                      ...(b.items || []),
                                      { url: '', alt: { ...EMPTY_LOCALIZED }, caption: { ...EMPTY_LOCALIZED } }
                                    ]
                                  }))
                                }
                                className="btn-secondary h-8! px-3! rounded-xl! text-xs! font-bold cursor-pointer"
                              >
                                + Foto
                              </button>
                            )}
                          </div>
                          {(block.items || []).map((item, itemIdx) => (
                            <div key={itemIdx} className="p-4 rounded-2xl bg-solid-card border border-solid-border flex flex-col gap-3">
                              <div className="flex justify-between items-center">
                                <span className="text-[11px] font-bold uppercase text-ink-muted">Foto #{itemIdx + 1}</span>
                                {(block.items || []).length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateBlock(idx, (b) => ({
                                        ...b,
                                        items: b.items.filter((_, j) => j !== itemIdx)
                                      }))
                                    }
                                    className="text-xs font-bold text-danger hover:underline cursor-pointer"
                                  >
                                    Remover
                                  </button>
                                )}
                              </div>
                              <SiteImageField
                                value={item.url}
                                onChange={(url) =>
                                  updateBlock(idx, (b) => ({
                                    ...b,
                                    items: b.items.map((it, j) => (j === itemIdx ? { ...it, url } : it))
                                  }))
                                }
                              />
                              <LocalizedInput
                                label="Legenda"
                                value={item.caption}
                                onChange={(val) =>
                                  updateBlock(idx, (b) => ({
                                    ...b,
                                    items: b.items.map((it, j) => (j === itemIdx ? { ...it, caption: val, alt: val } : it))
                                  }))
                                }
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {block.type === 'list' && (
                        <div className="flex flex-col gap-3.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateBlock(idx, (b) => ({ ...b, ordered: false }))}
                                className={`h-8 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                  !block.ordered
                                    ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                                    : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)!'
                                }`}
                              >
                                Tópicos
                              </button>
                              <button
                                type="button"
                                onClick={() => updateBlock(idx, (b) => ({ ...b, ordered: true }))}
                                className={`h-8 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                  block.ordered
                                    ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                                    : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)!'
                                }`}
                              >
                                Numerada
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(idx, (b) => ({
                                  ...b,
                                  items: [...(b.items || []), { ...EMPTY_LOCALIZED }]
                                }))
                              }
                              className="btn-secondary h-8! px-3! rounded-xl! text-xs! font-bold cursor-pointer"
                            >
                              + Item
                            </button>
                          </div>
                          {(block.items || []).map((item, itemIdx) => (
                            <div key={itemIdx} className="flex items-start gap-2.5">
                              <div className="flex-1">
                                <LocalizedInput
                                  label={`Item ${itemIdx + 1}`}
                                  value={item}
                                  onChange={(val) =>
                                    updateBlock(idx, (b) => ({
                                      ...b,
                                      items: b.items.map((it, j) => (j === itemIdx ? val : it))
                                    }))
                                  }
                                />
                              </div>
                              {(block.items || []).length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBlock(idx, (b) => ({
                                      ...b,
                                      items: b.items.filter((_, j) => j !== itemIdx)
                                    }))
                                  }
                                  className="mt-8 w-9 h-9 rounded-xl bg-solid-card border border-solid-border text-danger flex items-center justify-center cursor-pointer"
                                >
                                  <X size={14} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {block.type === 'quote' && (
                        <div className="flex flex-col gap-4">
                          <LocalizedInput
                            label="Citação"
                            multiline
                            rows={2}
                            value={block.text}
                            onChange={(val) => updateBlock(idx, (b) => ({ ...b, text: val }))}
                          />
                          <LocalizedInput
                            label="Autor (Opcional)"
                            value={block.author}
                            onChange={(val) => updateBlock(idx, (b) => ({ ...b, author: val }))}
                          />
                        </div>
                      )}

                      {block.type === 'callout' && (
                        <div className="flex flex-col gap-4">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-ink-muted">Estilo:</span>
                            {[
                              { id: 'gold', label: 'Dourado' },
                              { id: 'info', label: 'Informativo' },
                              { id: 'warning', label: 'Aviso' }
                            ].map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => updateBlock(idx, (b) => ({ ...b, tone: t.id }))}
                                className={`h-8 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                  block.tone === t.id
                                    ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                                    : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)!'
                                }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>
                          <LocalizedInput
                            label="Título do Destaque"
                            value={block.title}
                            onChange={(val) => updateBlock(idx, (b) => ({ ...b, title: val }))}
                          />
                          <LocalizedInput
                            label="Texto do Destaque"
                            multiline
                            rows={2}
                            value={block.text}
                            onChange={(val) => updateBlock(idx, (b) => ({ ...b, text: val }))}
                          />
                        </div>
                      )}

                      {block.type === 'info_grid' && (
                        <div className="flex flex-col gap-3.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-ink-muted">Pares de Informação</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(idx, (b) => ({
                                  ...b,
                                  items: [
                                    ...(b.items || []),
                                    { label: { ...EMPTY_LOCALIZED }, value: { ...EMPTY_LOCALIZED } }
                                  ]
                                }))
                              }
                              className="btn-secondary h-8! px-3! rounded-xl! text-xs! font-bold cursor-pointer"
                            >
                              + Linha
                            </button>
                          </div>
                          {(block.items || []).map((item, itemIdx) => (
                            <div key={itemIdx} className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_auto] gap-4 items-end p-4 rounded-2xl bg-solid-card border border-solid-border">
                              <LocalizedInput
                                label="Rótulo"
                                value={item.label}
                                onChange={(val) =>
                                  updateBlock(idx, (b) => ({
                                    ...b,
                                    items: b.items.map((it, j) => (j === itemIdx ? { ...it, label: val } : it))
                                  }))
                                }
                              />
                              <LocalizedInput
                                label="Valor"
                                value={item.value}
                                onChange={(val) =>
                                  updateBlock(idx, (b) => ({
                                    ...b,
                                    items: b.items.map((it, j) => (j === itemIdx ? { ...it, value: val } : it))
                                  }))
                                }
                              />
                              {(block.items || []).length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBlock(idx, (b) => ({
                                      ...b,
                                      items: b.items.filter((_, j) => j !== itemIdx)
                                    }))
                                  }
                                  className="h-11 w-11 rounded-xl bg-solid-panel border border-solid-border text-danger flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {block.type === 'button' && (
                        <div className="flex flex-col gap-4">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-ink-muted">Variante:</span>
                            {[
                              { id: 'gold', label: 'Dourado' },
                              { id: 'glass', label: 'Vidro' }
                            ].map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => updateBlock(idx, (b) => ({ ...b, variant: v.id }))}
                                className={`h-8 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                  block.variant === v.id
                                    ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                                    : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)!'
                                }`}
                              >
                                {v.label}
                              </button>
                            ))}
                          </div>
                          <LocalizedInput
                            label="Texto do Botão"
                            value={block.label}
                            onChange={(val) => updateBlock(idx, (b) => ({ ...b, label: val }))}
                          />
                          <div className="flex flex-col gap-2">
                            <label className="text-xs font-bold text-ink">URL de Destino (https://)</label>
                            <input
                              type="url"
                              value={block.url || ''}
                              onChange={(e) => updateBlock(idx, (b) => ({ ...b, url: e.target.value }))}
                              placeholder="https://..."
                              className="pos-input h-11! px-4! rounded-xl! text-[13px]! font-semibold"
                            />
                          </div>
                        </div>
                      )}

                      {block.type === 'divider' && (
                        <div className="py-2 flex items-center gap-3">
                          <div className="flex-1 h-px bg-solid-border-strong" />
                          <span className="text-[10px] font-bold uppercase text-ink-muted">Linha Divisória</span>
                          <div className="flex-1 h-px bg-solid-border-strong" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="marketing-tab flex-1 flex flex-col min-h-0 gap-5 relative">
      <MarketingModalHeaderActions>
        <button
          type="button"
          onClick={handleCreateNew}
          className="btn-primary h-10! px-4! rounded-xl! shadow-md text-[13px]! font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Plus size={16} />
          <span>Nova Publicação</span>
        </button>
      </MarketingModalHeaderActions>

      <div className="flex flex-wrap items-center justify-between gap-3 marketing-toolbar bg-solid-panel border border-solid-border-strong rounded-3xl p-3 shrink-0 shadow-sm">
        <div
          {...filterBarDrag.dragProps}
          className="marketing-post-filters flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5 cursor-grab active:cursor-grabbing"
        >
          {[
            { value: 'ALL', label: 'Todos', count: counts.ALL },
            { value: 'PUBLISHED', label: 'Publicados', count: counts.PUBLISHED },
            { value: 'DRAFT', label: 'Rascunhos', count: counts.DRAFT },
            { value: 'ARCHIVED', label: 'Arquivados', count: counts.ARCHIVED }
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`marketing-post-status-filter h-10 px-4 rounded-xl text-xs font-bold shrink-0 border cursor-pointer transition-all ${
                statusFilter === tab.value
                  ? 'marketing-tab-selected'
                  : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)! hover:border-(--color-ink)!'
              }`}
            >
              {tab.label} ({tab.count || 0})
            </button>
          ))}

          <div className="marketing-post-status-filter w-px h-6 bg-solid-border-strong mx-1 shrink-0" />

          {[{ value: 'ALL', label: compact ? 'Todos' : 'Todas Cat.' }, ...CATEGORY_OPTIONS].map((cat) => (
            <button
              key={cat.value}
              type="button"
              onClick={() => setCategoryFilter(cat.value)}
              className={`marketing-post-category-filter h-9 px-3 rounded-xl text-[11.5px] font-bold shrink-0 border cursor-pointer transition-all ${
                categoryFilter === cat.value
                  ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                  : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)! hover:border-(--color-ink)!'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45 text-ink" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar publicação..."
            className="pos-input w-full h-10! rounded-xl! pl-9! pr-8! text-xs font-semibold bg-(--color-solid-card)!"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100 cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {error}
        </div>
      )}

      {feedback && (
        <div className="px-4 py-3 rounded-2xl bg-success-soft border border-success/30 text-success text-xs font-bold flex items-center gap-2 shrink-0">
          <Check size={14} />
          <span>{feedback}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <Loader2 size={24} className="animate-spin text-accent" />
          <span className="text-xs font-semibold opacity-60">Carregando publicações...</span>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center border border-dashed border-solid-border-strong rounded-3xl p-8">
          <Newspaper size={28} className="opacity-40" />
          <div>
            <p className="text-sm font-bold text-ink">Nenhuma publicação encontrada</p>
            <p className="text-xs text-ink-muted mt-1">
              Crie artigos de eventos, novidades ou guia. As 12 publicações mais recentes aparecem no feed do site.
            </p>
          </div>
        </div>
      ) : (
        <div
          {...listDrag.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 pb-12 flex flex-col gap-3 cursor-grab active:cursor-grabbing"
        >
          {filteredPosts.map((post) => {
            const statusMeta = STATUS_OPTIONS.find((s) => s.value === post.status) || STATUS_OPTIONS[0];
            return (
              <div
                key={post.id}
                className="marketing-post-row list-card p-4 px-5 flex items-center justify-between gap-4 border border-solid-border hover:border-solid-border-strong"
              >
                <div className="marketing-post-mobile">
                  <div className="marketing-post-cover-column">
                    <span className="marketing-post-category">{CATEGORY_OPTIONS.find((category) => category.value === post.category)?.label || post.category}</span>
                    <div className="marketing-post-photo">
                      {post.coverImageUrl ? <img src={post.coverImageUrl} alt={post.title?.pt} /> : <Newspaper size={18} aria-hidden="true" />}
                    </div>
                    <span className={'marketing-post-badge ' + statusMeta.badge}>{statusMeta.label}</span>
                  </div>
                  <div className="marketing-post-mobile-copy">
                    <strong title={post.title?.pt}>{post.title?.pt}</strong>
                    <small title={post.slug}>/{post.slug}</small>
                    <small>{(post.blocks || []).length} blocos</small>
                    {post.ctaCampaignName && <small className="text-accent truncate" title={post.ctaCampaignName}>{post.ctaCampaignName}</small>}
                  </div>
                  <div className="marketing-post-mobile-end">
                    <time>{formatPostDate(post.publishedAt || post.createdAt)}</time>
                    <div>
                      <button type="button" onClick={() => handleEditPost(post)} aria-label="Editar publicação" title="Editar publicação"><Edit2 size={15} /></button>
                      <button type="button" onClick={() => setPostToDelete(post)} aria-label="Excluir publicação" title="Excluir publicação"><Trash2 size={15} /></button>
                    </div>
                  </div>
                </div>
                <div className="marketing-post-desktop flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-18 h-13 rounded-xl bg-solid-panel border border-solid-border overflow-hidden flex items-center justify-center shrink-0">
                    {post.coverImageUrl ? (
                      <img src={post.coverImageUrl} alt={post.title?.pt} className="w-full h-full object-cover" />
                    ) : (
                      <Newspaper size={18} className="opacity-35" />
                    )}
                  </div>
                  <div className="flex flex-col min-w-0 flex-1 gap-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <strong className="text-sm font-bold text-ink truncate">{post.title?.pt}</strong>
                      <span className="px-2 py-0.5 rounded-md bg-solid-panel text-[10px] font-bold uppercase text-ink-muted shrink-0">
                        {post.category}
                      </span>
                    </div>
                    <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[11.5px] font-semibold text-ink-muted">
                      <span className="font-mono truncate">/{post.slug}</span>
                      <span>·</span>
                      <span>{(post.blocks || []).length} blocos</span>
                      <span>·</span>
                      <span className="tabular-nums">{formatPostDate(post.publishedAt || post.createdAt)}</span>
                      {post.ctaCampaignName && (
                        <>
                          <span>·</span>
                          <span className="text-accent">Cupom: {post.ctaCampaignName}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="marketing-post-desktop flex items-center gap-2.5 shrink-0">
                  <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase border ${statusMeta.badge}`}>
                    {statusMeta.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleEditPost(post)}
                    className="w-9 h-9 rounded-xl bg-solid-panel border border-solid-border hover:bg-accent hover:text-white text-ink-muted flex items-center justify-center cursor-pointer transition-colors"
                    title="Editar publicação"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostToDelete(post)}
                    className="w-9 h-9 rounded-xl bg-solid-panel border border-solid-border hover:bg-danger hover:text-white text-ink-muted flex items-center justify-center cursor-pointer transition-colors"
                    title="Excluir publicação"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {postToDelete && (
        <div
          className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setPostToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80"
          >
            <div className="text-center flex flex-col gap-1.5">
              <h3 className="text-base font-bold text-ink">Excluir Publicação?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                <strong>{postToDelete.title?.pt}</strong> será removida permanentemente do site.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPostToDelete(null)}
                className="flex-1 h-10 rounded-xl bg-solid-panel border border-solid-border text-xs font-bold text-ink cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletePostMutation.isPending}
                onClick={handleConfirmDelete}
                className="flex-1 h-10 rounded-xl bg-danger text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}