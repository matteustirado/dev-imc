import { useRef, useState, useEffect } from 'react';
import { PackageSearch, DollarSign, Loader2, ChevronDown, Scale, Target, Camera, Barcode, Box, X } from 'lucide-react';
import { PACK_NAMES } from './useStock';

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

  return (
    <div className="flex flex-col gap-1.5 relative" ref={ref}>
      <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">{icon} {label}</label>
      <button type="button" onClick={() => setIsOpen(!isOpen)} className={`w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer ${isOpen ? 'border-accent bg-solid-panel' : ''}`}>
        <span className="truncate pr-2">{value}</span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
      </button>
      {isOpen && (
        <div ref={listRef} onPointerDown={handlePointerDown} onPointerLeave={handlePointerLeave} onPointerUp={handlePointerUp} onPointerMove={handlePointerMove} className="dropdown-content no-scrollbar z-50">
          {options.map(opt => (
            <button key={opt} type="button" onClick={(e) => handleOptionClick(opt, e)} className={`dropdown-item ${value === opt ? 'active' : ''}`}>{opt}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function StockItemForm({ formData, setFormData, onSave, isPending, error, categories, units }) {
  const fileInputRef = useRef(null);
  const formScrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const optimized = await compressImageToDataUrl(file);
      setFormData(prev => ({ ...prev, imageBase64: optimized }));
    } catch {
      return;
    }
  };

  const handleRemovePhoto = (e) => {
    e.stopPropagation();
    setFormData(prev => ({ ...prev, imageBase64: null }));
  };

  const handleDecimalInput = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: sanitizeDecimal(value) }));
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
            <PackageSearch size={16} className="text-accent" /> Informações Básicas do Produto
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Nome do Produto</label>
                  <input type="text" required value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Rum Bacardi Carta Blanca" className="pos-input font-semibold" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Fornecedor Padrão (Opcional)</label>
                  <input type="text" value={formData.supplier || ''} onChange={(e) => setFormData({ ...formData, supplier: e.target.value })} placeholder="Ex: Ambev Distribuidora" className="pos-input font-semibold" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
                    <Barcode size={14} className="text-ink-muted" /> Cód. Barras (EAN)
                  </label>
                  <input type="text" value={formData.barcode || ''} onChange={(e) => setFormData({ ...formData, barcode: e.target.value.replace(/\D/g, '') })} placeholder="7890000000000" className="pos-input font-semibold tabular-nums" />
                </div>
                <CustomSelect label="Categoria" value={formData.category} options={categories} onChange={(val) => setFormData({ ...formData, category: val })} />
                <CustomSelect label="Und. de Baixa / Medida" icon={<Scale size={14} className="text-accent" />} value={formData.unit} options={units} onChange={(val) => setFormData({ ...formData, unit: val })} />
              </div>
            </div>
          </div>
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <Box size={16} className="text-accent" /> Agrupamento / Recipiente
          </h3>
          <p className="text-[12px] text-ink-muted leading-relaxed -mt-2">
            Defina o recipiente ou pacote para facilitar a contagem física e o fracionamento nas receitas. Ex: 1 <strong>Garrafa</strong> = <strong>750</strong> ML, 1 <strong>Fardo</strong> = <strong>6</strong> UN ou 1 <strong>Saco</strong> = <strong>1000</strong> GRAMAS.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CustomSelect label="Tipo de Agrupamento / Recipiente" value={formData.packName} options={PACK_NAMES} onChange={(val) => setFormData({ ...formData, packName: val })} />
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Volume ou Qtd ({formData.unit}) em 1 {formData.packName}</label>
              <div className="relative">
                <input type="text" inputMode="decimal" required value={formData.unitsPerPack ?? ''} onChange={(e) => handleDecimalInput('unitsPerPack', e.target.value)} placeholder="1" className="pos-input pr-16! tabular-nums font-semibold" />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[11px] font-bold text-ink-muted uppercase pointer-events-none">{formData.unit}</span>
              </div>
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
            <Target size={16} className="text-success" /> Posição Atual e Alertas
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Estoque Físico Total ({formData.unit})</label>
              <input type="text" inputMode="decimal" required value={formData.currentStock ?? ''} onChange={(e) => handleDecimalInput('currentStock', e.target.value)} placeholder="0" className="pos-input tabular-nums font-semibold" />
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
        </div>

        {error && <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-sm font-semibold flex items-center gap-2 mt-2">⚠️ {error}</div>}
      </form>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button type="button" onClick={onSave} disabled={isPending} className="btn-primary flex-1 shadow-lg disabled:opacity-50 h-12! text-[15px]">
          {isPending ? <Loader2 size={18} className="animate-spin" /> : formData.id ? 'Salvar Edição' : 'Cadastrar Produto'}
        </button>
      </div>
    </div>
  );
}