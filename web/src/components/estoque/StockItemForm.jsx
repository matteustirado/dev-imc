import { useRef, useState, useEffect } from 'react';
import {
  PackageSearch,
  DollarSign,
  Loader2,
  ChevronDown,
  Scale,
  Target,
  Camera,
  Barcode,
  Box,
  X,
  Tag,
  ShieldCheck,
  CalendarClock,
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Plus,
  Trash2,
  Star
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import {
  PACK_NAMES,
  BASE_UNITS,
  CATALOG_STATUSES,
  STORAGE_CONDITIONS,
  PENDING_REASONS,
  PENDING_REASON_LABELS,
  createEmptyPack
} from './useStock';
import { formatCurrency } from '../checkin/useCheckIn';
import { StockItemCandidateSearch } from './StockItemCandidateSearch';

const sanitizeDecimal = (value) => {
  const normalized = String(value).replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
};

function compressImageToDataUrl(file, maxDimension = 900, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      if (file.type === 'image/gif') {
        resolve(dataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const webp = canvas.toDataURL('image/webp', quality);
        resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function CustomSelect({ label, value, options, onChange, icon }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef(null);
  const listDrag = useDragToScroll('y');

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedLabel =
    options.find((opt) => (typeof opt === 'object' ? opt.value === value : opt === value))?.label ??
    value;

  return (
    <div className="flex flex-col gap-1.5 relative" ref={ref}>
      <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">{icon} {label}</label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`select-trigger w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer ${isOpen ? 'border-accent bg-solid-panel' : ''}`}
      >
        <span className="truncate pr-2">{selectedLabel}</span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
      </button>
      {isOpen && (
        <div {...listDrag.dragProps} className="dropdown-content no-scrollbar z-50 cursor-grab active:cursor-grabbing">
          {options.map((opt) => {
            const optVal = typeof opt === 'object' ? opt.value : opt;
            const optLabel = typeof opt === 'object' ? opt.label : opt;
            return (
              <button
                key={optVal}
                type="button"
                onClick={() => {
                  onChange(optVal);
                  setIsOpen(false);
                }}
                className={`dropdown-item ${value === optVal ? 'active' : ''}`}
              >
                {optLabel}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function StockItemForm({
  formData,
  setFormData,
  onSave,
  onUseExistingItem,
  canReactivate = false,
  onReactivateItem,
  isReactivating = false,
  isPending,
  error,
  categories,
  units,
  canAdjustBalance = true
}) {
  const fileInputRef = useRef(null);
  const packsSectionRef = useRef(null);
  const formDrag = useDragToScroll('y');
  const [separateConfirmed, setSeparateConfirmed] = useState(false);
  const [pendingsExpanded, setPendingsExpanded] = useState(false);

  const packsList = Array.isArray(formData.packs) ? formData.packs : [];
  const pendingsList = Array.isArray(formData.pendings) ? formData.pendings : [];
  const openPendings = pendingsList.filter((p) => !p.isResolved);
  const resolvedPendings = pendingsList.filter((p) => p.isResolved);

  const hasConfirmedPack = packsList.some((p) => parseFloat(p.packContent) > 0);
  const hasUnconfirmedPack = packsList.some(
    (p) => p.packName?.trim() && !(parseFloat(p.packContent) > 0)
  );
  const isEffectiveDraft = Boolean(
    formData.isDraft ||
      (packsList.length > 0
        ? !hasConfirmedPack
        : !(parseFloat(formData.packContent) > 0))
  );

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const optimized = await compressImageToDataUrl(file);
      setFormData((prev) => ({ ...prev, imageBase64: optimized }));
    } catch {
      return;
    }
  };

  const handleRemovePhoto = (e) => {
    e.stopPropagation();
    setFormData((prev) => ({ ...prev, imageBase64: null }));
  };

  const handleDecimalInput = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: sanitizeDecimal(value) }));
  };

  const handleAddPackRow = () => {
    setFormData((prev) => {
      const current = Array.isArray(prev.packs) ? prev.packs : [];
      return {
        ...prev,
        packs: [...current, createEmptyPack(current.length === 0)]
      };
    });
  };

  const handlePackChange = (packKey, field, value) => {
    setFormData((prev) => {
      const current = Array.isArray(prev.packs) ? prev.packs : [];
      const updated = current.map((p) => {
        const key = p.id || p.tempKey;
        if (field === 'isDefault') {
          return { ...p, isDefault: key === packKey };
        }
        if (key !== packKey) return p;
        const nextVal = field === 'packContent' ? sanitizeDecimal(value) : field === 'barcode' ? value.replace(/\D/g, '') : value;
        return { ...p, [field]: nextVal };
      });
      const anyConfirmed = updated.some((p) => parseFloat(p.packContent) > 0);
      return {
        ...prev,
        packs: updated,
        isDraft: anyConfirmed ? false : prev.isDraft
      };
    });
  };

  const handleRemovePackRow = (packKey) => {
    setFormData((prev) => {
      const filtered = (Array.isArray(prev.packs) ? prev.packs : []).filter(
        (p) => (p.id || p.tempKey) !== packKey
      );
      if (filtered.length > 0 && !filtered.some((p) => p.isDefault)) {
        filtered[0] = { ...filtered[0], isDefault: true };
      }
      return { ...prev, packs: filtered };
    });
  };

  const handleAddPackToExistingCandidate = (candidate) => {
    const draftPack =
      packsList.find((p) => p.packName?.trim()) ||
      (formData.packName
        ? {
            id: null,
            tempKey: `pack-${Date.now()}`,
            packName: formData.packName,
            packContent: formData.packContent || '',
            barcode: formData.barcode || '',
            isDefault: candidate.packs.length === 0,
            notes: ''
          }
        : createEmptyPack(candidate.packs.length === 0));

    setFormData({
      ...candidate,
      packs: [...candidate.packs, { ...draftPack, id: null, tempKey: `pack-${Date.now()}` }]
    });

    setTimeout(() => {
      packsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  };

  const handleTogglePendingReason = (reasonValue) => {
    setFormData((prev) => {
      const current = Array.isArray(prev.pendings) ? prev.pendings : [];
      const openIdx = current.findIndex((p) => p.reason === reasonValue && !p.isResolved);

      if (openIdx >= 0) {
        const target = current[openIdx];
        if (target.id) {
          return {
            ...prev,
            pendings: current.map((p, idx) =>
              idx === openIdx ? { ...p, isResolved: true, resolvedAt: new Date().toISOString() } : p
            )
          };
        }
        return {
          ...prev,
          pendings: current.filter((_, idx) => idx !== openIdx)
        };
      }

      return {
        ...prev,
        pendings: [
          ...current,
          {
            id: null,
            tempKey: `${reasonValue}-${Date.now()}`,
            reason: reasonValue,
            note: '',
            origin: '',
            isResolved: false
          }
        ]
      };
    });
  };

  const handlePendingFieldChange = (reasonValue, field, value) => {
    setFormData((prev) => ({
      ...prev,
      pendings: (Array.isArray(prev.pendings) ? prev.pendings : []).map((p) =>
        p.reason === reasonValue && !p.isResolved ? { ...p, [field]: value } : p
      )
    }));
  };

  const handleReopenResolvedPending = (pendingRecord) => {
    setFormData((prev) => ({
      ...prev,
      pendings: (Array.isArray(prev.pendings) ? prev.pendings : []).map((p) =>
        p.id && p.id === pendingRecord.id
          ? { ...p, isResolved: false, resolvedAt: null, resolvedByName: null }
          : p
      )
    }));
  };

  const lockStockInput = !canAdjustBalance || isEffectiveDraft;

  return (
    <div className="flex flex-col h-full min-h-0 max-w-4xl mx-auto w-full">
      <div
        {...formDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 pb-6 cursor-grab active:cursor-grabbing"
      >
        <form onSubmit={onSave} className="flex flex-col gap-5 pt-2">
          {!formData.id && (
            <StockItemCandidateSearch
              formData={formData}
              separateConfirmed={separateConfirmed}
              canReactivate={canReactivate}
              isReactivating={isReactivating}
              onUseExisting={(candidate) => onUseExistingItem?.(candidate)}
              onAddPackToExisting={handleAddPackToExistingCandidate}
              onReactivateExisting={onReactivateItem}
              onConfirmSeparate={() => setSeparateConfirmed(true)}
            />
          )}

          <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-solid-border pb-3">
              <h3 className="text-sm font-bold text-ink flex items-center gap-2 pointer-events-none">
                <PackageSearch size={16} className="text-accent" /> Identificação & Situação Cadastral
              </h3>
              {formData.id ? (
                <span className="text-[10.5px] font-mono font-bold px-2.5 py-1 rounded-lg bg-solid-panel border border-solid-border text-ink-muted">
                  ID imutável: {formData.id}
                </span>
              ) : (
                <span className="text-[10.5px] font-semibold text-ink-muted">
                  UUID único gerado automaticamente no servidor ao salvar
                </span>
              )}
            </div>

            <div className="flex flex-col xl:flex-row items-start gap-6">
              <div className="flex flex-col gap-2 shrink-0">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Foto (Opcional)</label>
                <div
                  data-no-drag="true"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-24 h-24 rounded-2xl border-2 border-dashed border-solid-border-strong bg-solid-panel hover:bg-solid-border flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors overflow-hidden relative group"
                >
                  {formData.imageBase64 ? (
                    <>
                      <img src={formData.imageBase64} alt="Preview" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"><Camera size={20} className="text-white" /></div>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        title="Remover imagem"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 hover:bg-danger text-white flex items-center justify-center z-10 transition-colors cursor-pointer"
                      >
                        <X size={12} strokeWidth={2.5} />
                      </button>
                    </>
                  ) : (<Camera size={24} className="opacity-40 text-ink" />)}
                </div>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" ref={fileInputRef} onChange={handlePhotoUpload} className="hidden" />
              </div>

              <div className="flex-1 w-full flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_1fr] gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted pointer-events-none">Nome do Insumo *</label>
                    <input
                      type="text"
                      required
                      value={formData.name || ''}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Ex: Gin London Dry"
                      className="pos-input font-semibold"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted pointer-events-none">Marca (Opcional)</label>
                    <input
                      type="text"
                      value={formData.brand || ''}
                      onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                      placeholder="Ex: Tanqueray"
                      className="pos-input font-semibold"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted pointer-events-none">Variante / Sabor (Opcional)</label>
                    <input
                      type="text"
                      value={formData.variant || ''}
                      onChange={(e) => setFormData({ ...formData, variant: e.target.value })}
                      placeholder="Ex: Sevilla / Zero / Lata 350ml"
                      className="pos-input font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted flex items-center gap-1 pointer-events-none">
                      <Tag size={12} /> SKU / Ref. (Opcional)
                    </label>
                    <input
                      type="text"
                      value={formData.sku || ''}
                      onChange={(e) => setFormData({ ...formData, sku: e.target.value.toUpperCase() })}
                      placeholder="Opcional (ex: B-002)"
                      className="pos-input font-mono font-bold uppercase"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted pointer-events-none">Fornecedor Padrão (Opcional)</label>
                    <input
                      type="text"
                      value={formData.supplier || ''}
                      onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                      placeholder="Ex: GRF Distribuidora"
                      className="pos-input font-semibold"
                    />
                  </div>
                  <CustomSelect
                    label="Situação Cadastral"
                    icon={<ShieldCheck size={13} className="text-accent" />}
                    value={formData.catalogStatus || 'ACTIVE'}
                    options={CATALOG_STATUSES}
                    onChange={(val) => setFormData({ ...formData, catalogStatus: val })}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
                      <Barcode size={14} className="text-ink-muted" /> Cód. Barras Unitário (EAN)
                    </label>
                    <input
                      type="text"
                      value={formData.barcode || ''}
                      onChange={(e) => setFormData({ ...formData, barcode: e.target.value.replace(/\D/g, '') })}
                      placeholder="7890000000000"
                      className="pos-input font-semibold tabular-nums"
                    />
                  </div>
                  <CustomSelect label="Categoria" value={formData.category} options={categories} onChange={(val) => setFormData({ ...formData, category: val })} />
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted pointer-events-none">Família / Grupo</label>
                    <input
                      type="text"
                      value={formData.family || ''}
                      onChange={(e) => setFormData({ ...formData, family: e.target.value })}
                      placeholder="Ex: Destilados / Preparos"
                      className="pos-input font-semibold"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div ref={packsSectionRef} className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-solid-border pb-3">
              <div>
                <h3 className="text-sm font-bold text-ink flex items-center gap-2 pointer-events-none">
                  <Box size={16} className="text-accent" /> Unidade de Estoque & Embalagens de Compra
                </h3>
                <p className="text-[11.5px] text-ink-muted mt-0.5">
                  Um item tem uma unidade de contagem/baixa e pode ter várias apresentações de compra (ex.: Caixa 12 un, Fardo 6 un, Garrafa 750 ml).
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddPackRow}
                className="btn-secondary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} /> Adicionar embalagem
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <CustomSelect
                label="Unidade-Base (Cotação / Conversão)"
                icon={<Scale size={14} className="text-accent" />}
                value={formData.baseUnit || 'un'}
                options={BASE_UNITS}
                onChange={(val) => setFormData({ ...formData, baseUnit: val })}
              />
              <CustomSelect
                label="Unidade de Contagem / Baixa"
                value={formData.unit}
                options={units}
                onChange={(val) => setFormData({ ...formData, unit: val })}
              />
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">
                  Fator rápido p/ Contagem ({formData.unit})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={formData.unitsPerPack ?? ''}
                  onChange={(e) => handleDecimalInput('unitsPerPack', e.target.value)}
                  placeholder="1"
                  className="pos-input tabular-nums font-semibold"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {packsList.length === 0 ? (
                <div className="p-4 rounded-2xl border border-dashed border-solid-border-strong bg-solid-panel/40 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-ink-muted">
                    Nenhuma embalagem de compra cadastrada ainda. Sem conteúdo confirmado, o item será salvo como <strong>Rascunho</strong> (sem inventar "1 unidade").
                  </span>
                  <button
                    type="button"
                    onClick={handleAddPackRow}
                    className="h-8 px-3 rounded-xl bg-accent-soft text-accent border border-accent/30 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} /> Criar primeira embalagem
                  </button>
                </div>
              ) : (
                packsList.map((pack) => {
                  const key = pack.id || pack.tempKey;
                  const unconfirmed = !(parseFloat(pack.packContent) > 0);
                  return (
                    <div
                      key={key}
                      className={`p-3.5 rounded-2xl border grid grid-cols-1 md:grid-cols-[1.2fr_1fr_1.1fr_auto_auto] gap-2.5 items-end ${
                        unconfirmed
                          ? 'bg-warning-soft/15 border-warning/40'
                          : 'bg-solid-panel/60 border-solid-border'
                      }`}
                    >
                      <div className="flex flex-col gap-1">
                        <label className="text-[10.5px] font-bold text-ink-muted">Nome da embalagem</label>
                        <input
                          type="text"
                          list="vortice-pack-names"
                          value={pack.packName || ''}
                          onChange={(e) => handlePackChange(key, 'packName', e.target.value)}
                          placeholder="Ex: Caixa c/ 12, Fardo, Garrafa"
                          className="pos-input h-9 text-xs font-semibold bg-solid-card"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[10.5px] font-bold text-ink-muted">
                          Conteúdo ({formData.baseUnit || 'un'})
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={pack.packContent ?? ''}
                          onChange={(e) => handlePackChange(key, 'packContent', e.target.value)}
                          placeholder="Vazio = a confirmar"
                          className="pos-input h-9 text-xs font-bold tabular-nums bg-solid-card"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[10.5px] font-bold text-ink-muted">Cód. barras (Opcional)</label>
                        <input
                          type="text"
                          value={pack.barcode || ''}
                          onChange={(e) => handlePackChange(key, 'barcode', e.target.value)}
                          placeholder="EAN da caixa/fardo"
                          className="pos-input h-9 text-xs font-mono bg-solid-card"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handlePackChange(key, 'isDefault', true)}
                        className={`h-9 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                          pack.isDefault
                            ? 'bg-accent text-white border-accent'
                            : 'bg-solid-card border-solid-border text-ink-muted hover:text-ink'
                        }`}
                        title="Definir como embalagem padrão"
                      >
                        <Star size={12} /> Padrão
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemovePackRow(key)}
                        className="w-9 h-9 rounded-xl bg-danger-soft text-danger hover:bg-danger hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                        title="Remover embalagem"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })
              )}
              <datalist id="vortice-pack-names">
                {PACK_NAMES.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            {(isEffectiveDraft || hasUnconfirmedPack) && (
              <div className="px-4 py-3 rounded-2xl bg-warning-soft/50 border border-warning/35 text-xs font-semibold text-ink flex items-start gap-2.5">
                <AlertTriangle size={15} className="text-warning shrink-0 mt-0.5" />
                <span>
                  {isEffectiveDraft
                    ? 'Nenhuma embalagem tem conteúdo confirmado: o item será salvo como Rascunho (sem inventar fator). Pode entrar em listas de cotação, mas fica bloqueado para recebimento, baixa ou pedido.'
                    : 'Há embalagem sem conteúdo confirmado: ela fica salva com pendência e bloqueada para recebimento até informar o fator.'}
                </span>
              </div>
            )}
          </div>

          <div className="surface-solid rounded-3xl overflow-hidden shadow-sm shrink-0 border border-solid-border">
            <button
              type="button"
              onClick={() => setPendingsExpanded((prev) => !prev)}
              className="w-full px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-solid-panel/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ClipboardList size={16} className="text-warning shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-ink">Pendências do Cadastro</span>
                    {openPendings.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning border border-warning/30 text-[10.5px] font-bold">
                        {openPendings.length} em aberto
                      </span>
                    )}
                    {resolvedPendings.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-solid-panel border border-solid-border text-ink-muted text-[10.5px] font-semibold">
                        {resolvedPendings.length} resolvida(s)
                      </span>
                    )}
                  </div>
                  <span className="text-[11.5px] text-ink-muted block mt-0.5">
                    {pendingsExpanded
                      ? 'Marque os motivos em aberto para voltar depois. A situação cadastral continua independente.'
                      : 'Clique para expandir e adicionar, editar ou resolver pendências deste insumo.'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {formData.id && (
                  <span className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border ${
                    formData.quoteStatus === 'QUOTED'
                      ? 'bg-success-soft text-success border-success/30'
                      : 'bg-warning-soft text-warning border-warning/30'
                  }`}>
                    {formData.quoteStatus === 'QUOTED' && formData.bestOfferSummary
                      ? `Cotado · ${formData.bestOfferSummary.supplierName} (${formatCurrency(formData.bestOfferSummary.packPrice)})`
                      : formData.quoteStatus === 'PRICE_TO_CONFIRM'
                        ? 'Preço a confirmar'
                        : 'Sem cotação'}
                  </span>
                )}
                <ChevronDown
                  size={17}
                  className={`text-ink-muted transition-transform duration-200 ${pendingsExpanded ? 'rotate-180 text-accent' : ''}`}
                />
              </div>
            </button>

            {pendingsExpanded && (
              <div className="px-6 pb-6 pt-3 border-t border-solid-border flex flex-col gap-4">
                <div className="flex flex-col gap-2.5">
                  {PENDING_REASONS.map((reasonObj) => {
                    const openRecord = openPendings.find((p) => p.reason === reasonObj.value);
                    const isChecked = Boolean(openRecord);

                    return (
                      <div
                        key={reasonObj.value}
                        className={`rounded-2xl border p-3.5 transition-colors ${
                          isChecked
                            ? 'bg-warning-soft/20 border-warning/40'
                            : 'bg-solid-panel/50 border-solid-border'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <label className="flex items-center gap-2.5 text-xs font-bold text-ink cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleTogglePendingReason(reasonObj.value)}
                              className="w-4 h-4 accent-amber-500 cursor-pointer"
                            />
                            <span>{reasonObj.label}</span>
                          </label>

                          {isChecked && openRecord?.id && (
                            <button
                              type="button"
                              onClick={() => handleTogglePendingReason(reasonObj.value)}
                              className="h-7 px-2.5 rounded-lg bg-success-soft hover:bg-success text-success hover:text-white border border-success/30 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <CheckCircle2 size={12} /> Marcar resolvida
                            </button>
                          )}
                        </div>

                        {isChecked && (
                          <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-2.5 mt-3">
                            <input
                              type="text"
                              value={openRecord.note || ''}
                              onChange={(e) => handlePendingFieldChange(reasonObj.value, 'note', e.target.value)}
                              placeholder="Observação curta sobre o que falta confirmar..."
                              maxLength={255}
                              className="pos-input h-9 text-xs font-medium bg-solid-card"
                            />
                            <input
                              type="text"
                              value={openRecord.origin || ''}
                              onChange={(e) => handlePendingFieldChange(reasonObj.value, 'origin', e.target.value)}
                              placeholder="Origem da dúvida (ex: V06, aba 01 Cadastro)"
                              maxLength={120}
                              className="pos-input h-9 text-xs font-semibold bg-solid-card"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {resolvedPendings.length > 0 && (
                  <div className="pt-3 border-t border-solid-border flex flex-col gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Histórico de pendências resolvidas ({resolvedPendings.length})
                    </span>
                    {resolvedPendings.map((rp) => (
                      <div
                        key={rp.id || `${rp.reason}-${rp.resolvedAt}`}
                        className="px-3.5 py-2.5 rounded-xl bg-solid-panel border border-solid-border flex flex-wrap items-center justify-between gap-2 text-xs opacity-80"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <CheckCircle2 size={13} className="text-success shrink-0" />
                            <strong className="text-ink">{PENDING_REASON_LABELS[rp.reason] || rp.reason}</strong>
                            {rp.origin && (
                              <span className="text-[10.5px] px-2 py-0.5 rounded bg-solid border border-solid-border text-ink-muted">
                                {rp.origin}
                              </span>
                            )}
                          </div>
                          {(rp.note || rp.resolvedAt) && (
                            <span className="text-[11px] text-ink-muted block mt-0.5">
                              {rp.note ? `${rp.note} · ` : ''}
                              {rp.resolvedAt
                                ? `Resolvida em ${new Date(rp.resolvedAt).toLocaleDateString('pt-BR')}${rp.resolvedByName ? ` por ${rp.resolvedByName}` : ''}`
                                : 'Marcada para resolver ao salvar'}
                            </span>
                          )}
                        </div>
                        {rp.id && (
                          <button
                            type="button"
                            onClick={() => handleReopenResolvedPending(rp)}
                            className="h-7 px-2.5 rounded-lg bg-solid hover:bg-warning-soft text-ink-muted hover:text-warning border border-solid-border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                          >
                            <RotateCcw size={11} /> Reabrir
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm shrink-0">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
              <CalendarClock size={16} className="text-accent" /> Validade, Etiqueta (8×5cm) & Ficha Técnica
            </h3>
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 text-xs font-bold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.requiresValidityLabel || formData.isPreparedItem)}
                  onChange={(e) => setFormData({ ...formData, requiresValidityLabel: e.target.checked })}
                  className="w-4 h-4 accent-sky-500 cursor-pointer"
                />
                <span>Exige etiqueta de validade ao abrir / fracionar</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.isPreparedItem)}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      isPreparedItem: e.target.checked,
                      requiresValidityLabel: e.target.checked ? true : formData.requiresValidityLabel
                    })
                  }
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
                <span>Item produzido na unidade (preparo, pré-batch)</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">
                  Validade após aberto / produzido (dias)
                </label>
                <input
                  type="number"
                  min="1"
                  max="1825"
                  value={formData.openedShelfLifeDays ?? ''}
                  onChange={(e) => setFormData({ ...formData, openedShelfLifeDays: e.target.value })}
                  placeholder="Ex: 5"
                  className="pos-input tabular-nums font-bold"
                />
              </div>
              <CustomSelect
                label="Condição de Conservação"
                value={formData.storageCondition || STORAGE_CONDITIONS[0]}
                options={STORAGE_CONDITIONS}
                onChange={(val) => setFormData({ ...formData, storageCondition: val })}
              />
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">
                  Teor Alcoólico — ABV % (p/ Fichas)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={formData.alcoholAbv ?? ''}
                  onChange={(e) => handleDecimalInput('alcoholAbv', e.target.value)}
                  placeholder="Ex: 43"
                  className="pos-input tabular-nums font-bold"
                />
              </div>
            </div>
          </div>

          <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm shrink-0">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
              <Target size={16} className="text-success" /> Posição Atual e Alertas
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">
                  Estoque Físico ({formData.unit}){lockStockInput ? ' · Bloqueado' : ''}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={lockStockInput}
                  value={formData.currentStock ?? ''}
                  onChange={(e) => handleDecimalInput('currentStock', e.target.value)}
                  placeholder="0"
                  className={`pos-input tabular-nums font-semibold ${lockStockInput ? 'opacity-50 cursor-not-allowed' : ''}`}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-warning pointer-events-none">Alerta de Estoque Mínimo ({formData.unit})</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={formData.minStock ?? ''}
                  onChange={(e) => handleDecimalInput('minStock', e.target.value)}
                  placeholder="0"
                  className="pos-input tabular-nums font-semibold border-warning/40 bg-warning-soft focus:border-warning text-[15px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
                  <DollarSign size={14} className="text-ink-muted" /> Custo Médio por {formData.unit} (Opcional)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={formData.avgCost ?? ''}
                  onChange={(e) => handleDecimalInput('avgCost', e.target.value)}
                  placeholder="0.00"
                  className="pos-input tabular-nums font-semibold"
                />
              </div>
            </div>
            {lockStockInput && (
              <span className="text-[11px] font-semibold text-ink-muted -mt-2">
                {isEffectiveDraft
                  ? 'Itens em rascunho não aceitam saldo físico até a confirmação de ao menos uma embalagem.'
                  : 'O perfil de Compras não altera saldo físico diretamente — entradas são feitas via Recebimento (NF-e).'}
              </span>
            )}
          </div>

          {error && (
            <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-sm font-semibold flex items-center gap-2 shrink-0">
              {error}
            </div>
          )}
        </form>
      </div>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button
          type="button"
          onClick={onSave}
          disabled={isPending}
          className="btn-primary flex-1 shadow-lg disabled:opacity-50 h-12! text-[15px] cursor-pointer"
        >
          {isPending
            ? <Loader2 size={18} className="animate-spin" />
            : isEffectiveDraft
              ? (formData.id ? 'Salvar Rascunho' : 'Salvar Novo Insumo (Rascunho)')
              : (formData.id ? 'Salvar Edição' : 'Salvar Novo Insumo')}
        </button>
      </div>
    </div>
  );
}
