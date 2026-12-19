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
  CalendarClock
} from 'lucide-react';
import { PACK_NAMES, BASE_UNITS, CATALOG_STATUSES, STORAGE_CONDITIONS } from './useStock';

const sanitizeDecimal = (value) => {
  const normalized = String(value).replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
};

const pluralizePack = (packName, count) => {
  if (!packName || count <= 1) return packName;
  if (packName.endsWith('ão')) return `${packName.slice(0, -2)}ões`;
  if (packName.endsWith('s')) return packName;
  return `${packName}s`;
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
  const listRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  useEffect(() => {
    const handleClickOutside = (e) => { if (ref.current && !ref.current.contains(e.target)) setIsOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current.isDown = true; drag.current.dragged = false;
    drag.current.startY = e.pageY - listRef.current.offsetTop;
    drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => { drag.current.isDown = false; if (listRef.current) listRef.current.style.cursor = 'auto'; };
  const handlePointerUp = () => { drag.current.isDown = false; if (listRef.current) listRef.current.style.cursor = 'auto'; };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const y = e.pageY - listRef.current.offsetTop;
    const walk = (y - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const handleOptionClick = (val, e) => {
    if (drag.current.dragged) { e.preventDefault(); e.stopPropagation(); return; }
    onChange(val); setIsOpen(false);
  };

  const selectedLabel =
    options.find((opt) => (typeof opt === 'object' ? opt.value === value : opt === value))?.label ??
    value;

  return (
    <div className="flex flex-col gap-1.5 relative" ref={ref}>
      <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">{icon} {label}</label>
      <button type="button" onClick={() => setIsOpen(!isOpen)} className={`w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer ${isOpen ? 'border-accent bg-solid-panel' : ''}`}>
        <span className="truncate pr-2">{selectedLabel}</span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
      </button>
      {isOpen && (
        <div ref={listRef} onPointerDown={handlePointerDown} onPointerLeave={handlePointerLeave} onPointerUp={handlePointerUp} onPointerMove={handlePointerMove} className="dropdown-content no-scrollbar z-50">
          {options.map((opt) => {
            const optVal = typeof opt === 'object' ? opt.value : opt;
            const optLabel = typeof opt === 'object' ? opt.label : opt;
            return (
              <button key={optVal} type="button" onClick={(e) => handleOptionClick(optVal, e)} className={`dropdown-item ${value === optVal ? 'active' : ''}`}>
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
  isPending,
  error,
  categories,
  units,
  canAdjustBalance = true
}) {
  const fileInputRef = useRef(null);
  const formScrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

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

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, button, select, textarea, .dropdown-content')) return;
    drag.current.isDown = true; drag.current.startY = e.pageY - formScrollRef.current.offsetTop; drag.current.scrollTop = formScrollRef.current.scrollTop;
    formScrollRef.current.style.cursor = 'grabbing';
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.pageY - formScrollRef.current.offsetTop - drag.current.startY) * 1.5;
    const maxScroll = formScrollRef.current.scrollHeight - formScrollRef.current.clientHeight;
    formScrollRef.current.scrollTop = Math.max(0, Math.min(drag.current.scrollTop - walk, maxScroll));
  };

  const unitsPerPackNum = parseFloat(formData.unitsPerPack) || 1;
  const currentStockNum = parseFloat(formData.currentStock) || 0;
  const equivalentPacks = unitsPerPackNum > 1 ? Math.floor(currentStockNum / unitsPerPackNum) : 0;
  const equivalentRemainder = unitsPerPackNum > 1 ? Math.round((currentStockNum - (equivalentPacks * unitsPerPackNum)) * 10000) / 10000 : 0;
  const lockStockInput = !canAdjustBalance;

  return (
    <div className="flex flex-col h-full min-h-0 max-w-4xl mx-auto w-full">
      <form
        ref={formScrollRef}
        onPointerDown={handlePointerDown}
        onPointerLeave={() => { drag.current.isDown = false; formScrollRef.current.style.cursor = 'grab'; }}
        onPointerUp={() => { drag.current.isDown = false; formScrollRef.current.style.cursor = 'grab'; }}
        onPointerMove={handlePointerMove}
        className="flex-1 flex flex-col gap-6 overflow-y-auto no-scrollbar px-2 pb-6 cursor-grab active:cursor-grabbing"
      >
        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm mt-2">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <PackageSearch size={16} className="text-accent" /> Identificação & Governança do Item
          </h3>

          <div className="flex flex-col xl:flex-row items-start gap-6">
            <div className="flex flex-col gap-2 shrink-0">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Foto (Opcional)</label>
              <div onClick={() => fileInputRef.current?.click()} className="w-24 h-24 rounded-2xl border-2 border-dashed border-solid-border-strong bg-solid-panel hover:bg-solid-border flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors overflow-hidden relative group">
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
              <div className="grid grid-cols-1 md:grid-cols-[140px_1fr] gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted flex items-center gap-1 pointer-events-none">
                    <Tag size={12} /> SKU / Cód.
                  </label>
                  <input
                    type="text"
                    value={formData.sku || ''}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value.toUpperCase() })}
                    placeholder="Ex: B-002"
                    className="pos-input font-mono font-bold uppercase"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Nome do Produto</label>
                  <input type="text" required value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Gin Tanqueray London Dry 750ml" className="pos-input font-semibold" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Família / Grupo</label>
                  <input type="text" value={formData.family || ''} onChange={(e) => setFormData({ ...formData, family: e.target.value })} placeholder="Ex: Gin / Destilados" className="pos-input font-semibold" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Fornecedor Padrão</label>
                  <input type="text" value={formData.supplier || ''} onChange={(e) => setFormData({ ...formData, supplier: e.target.value })} placeholder="Ex: GRF Distribuidora" className="pos-input font-semibold" />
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
                    <Barcode size={14} className="text-ink-muted" /> Cód. Barras (EAN)
                  </label>
                  <input type="text" value={formData.barcode || ''} onChange={(e) => setFormData({ ...formData, barcode: e.target.value.replace(/\D/g, '') })} placeholder="7890000000000" className="pos-input font-semibold tabular-nums" />
                </div>
                <CustomSelect label="Categoria" value={formData.category} options={categories} onChange={(val) => setFormData({ ...formData, category: val })} />
                <CustomSelect label="Und. de Baixa / Estoque" icon={<Scale size={14} className="text-accent" />} value={formData.unit} options={units} onChange={(val) => setFormData({ ...formData, unit: val })} />
              </div>
            </div>
          </div>
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <Box size={16} className="text-accent" /> Normalização de Cotação & Embalagem Padrão
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <CustomSelect
              label="Unidade-Base (Cotação)"
              value={formData.baseUnit || 'un'}
              options={BASE_UNITS}
              onChange={(val) => setFormData({ ...formData, baseUnit: val })}
            />
            <CustomSelect
              label="Embalagem Padrão"
              value={formData.packName}
              options={PACK_NAMES}
              onChange={(val) => setFormData({ ...formData, packName: val })}
            />
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">
                Conteúdo Padrão ({formData.baseUnit || 'un'})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={formData.packContent ?? formData.unitsPerPack ?? ''}
                onChange={(e) => handleDecimalInput('packContent', e.target.value)}
                placeholder="Ex: 750"
                className="pos-input tabular-nums font-semibold"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">
                Qtd ({formData.unit}) p/ Contagem
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={formData.unitsPerPack ?? ''}
                onChange={(e) => handleDecimalInput('unitsPerPack', e.target.value)}
                placeholder="1"
                className="pos-input tabular-nums font-semibold"
              />
            </div>
          </div>

          {unitsPerPackNum > 1 && currentStockNum > 0 && (
            <div className="px-4 py-2.5 rounded-xl bg-accent-soft/40 border border-accent/20 text-xs font-semibold text-ink flex items-center justify-between">
              <span>Equivalência do estoque atual ({currentStockNum.toLocaleString('pt-BR')} {formData.unit}):</span>
              <span className="font-bold text-accent tabular-nums">
                {equivalentPacks > 0 && `${equivalentPacks} ${pluralizePack(formData.packName, equivalentPacks)}`}
                {equivalentPacks > 0 && equivalentRemainder > 0 && ' e '}
                {equivalentRemainder > 0 && `${equivalentRemainder.toLocaleString('pt-BR')} ${formData.unit}`}
              </span>
            </div>
          )}
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm">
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
              <span>Item produzido na unidade (xarope, pré-batch, preparo)</span>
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

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm">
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
                required
                disabled={lockStockInput}
                value={formData.currentStock ?? ''}
                onChange={(e) => handleDecimalInput('currentStock', e.target.value)}
                placeholder="0"
                className={`pos-input tabular-nums font-semibold ${lockStockInput ? 'opacity-50 cursor-not-allowed' : ''}`}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-warning pointer-events-none">Alerta de Estoque Mínimo ({formData.unit})</label>
              <input type="text" inputMode="decimal" required value={formData.minStock ?? ''} onChange={(e) => handleDecimalInput('minStock', e.target.value)} placeholder="0" className="pos-input tabular-nums font-semibold border-warning/40 bg-warning-soft focus:border-warning text-[15px]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
                <DollarSign size={14} className="text-ink-muted" /> Custo Médio por {formData.unit}
              </label>
              <input type="text" inputMode="decimal" required value={formData.avgCost ?? ''} onChange={(e) => handleDecimalInput('avgCost', e.target.value)} placeholder="0.00" className="pos-input tabular-nums font-semibold" />
            </div>
          </div>
          {lockStockInput && (
            <span className="text-[11px] font-semibold text-ink-muted -mt-2">
              O perfil de Compras não altera saldo físico diretamente — entradas são feitas via Recebimento (NF-e) e ajustes via Contagem/Gerência.
            </span>
          )}
        </div>

        {error && <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-sm font-semibold flex items-center gap-2 mt-2">{error}</div>}
      </form>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button type="button" onClick={onSave} disabled={isPending} className="btn-primary flex-1 shadow-lg disabled:opacity-50 h-12! text-[15px] cursor-pointer">
          {isPending ? <Loader2 size={18} className="animate-spin" /> : formData.id ? 'Salvar Edição' : 'Cadastrar Produto'}
        </button>
      </div>
    </div>
  );
}
