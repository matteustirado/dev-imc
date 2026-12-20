import { useRef } from 'react';
import { Camera, Coffee, DollarSign, Loader2, Tag, Plus, AlertTriangle, Layers, Tablet, BookOpen, X } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { useStock } from '../estoque/useStock';
import { FULFILLMENT_STATIONS } from './useMenu';
import { MenuCustomSelect } from './MenuCustomSelect';
import { IngredientAutocomplete } from './IngredientAutocomplete';
import { StockComponentRow } from './StockComponentRow';

const sanitizeDecimal = (value) => {
  const normalized = String(value).replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
};

function compressImageToDataUrl(file, maxDimension = 1200, quality = 0.84) {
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

export function MenuForm({ formData, setFormData, onSave, isPending, error, categoryOptions = [], setGroup, groupOptions = [] }) {
  const fileInputRef = useRef(null);
  const { state: stockState } = useStock();
  const stockItems = stockState.stockItems || [];
  const formDrag = useDragToScroll('y');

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

  const handleMoneyInput = (field, value) => {
    const sanitized = sanitizeDecimal(value);
    setFormData((prev) => {
      if (field === 'price') {
        const hasPositive = parseFloat(sanitized) > 0;
        return {
          ...prev,
          price: sanitized,
          isDraft: hasPositive ? prev.isDraft : true
        };
      }
      return { ...prev, [field]: sanitized };
    });
  };

  const addIngredient = () => setFormData({ ...formData, ingredients: [...formData.ingredients, ''] });
  const updateIngredient = (index, value) => {
    const next = [...formData.ingredients];
    next[index] = value;
    setFormData({ ...formData, ingredients: next });
  };
  const removeIngredient = (index) => setFormData({ ...formData, ingredients: formData.ingredients.filter((_, i) => i !== index) });

  const stockComponents = formData.stockComponents || [];
  const addStockComponent = () => setFormData({ ...formData, stockComponents: [...stockComponents, { inventoryItemId: '', name: '', unit: 'UN', quantity: '' }] });
  const updateStockComponent = (index, updated) => {
    const next = [...stockComponents];
    next[index] = updated;
    setFormData({ ...formData, stockComponents: next });
  };
  const removeStockComponent = (index) => setFormData({ ...formData, stockComponents: stockComponents.filter((_, i) => i !== index) });

  const isServiceOrAdd = formData.group === 'Adicionais' || formData.group === 'Serviços';
  const activeStation = isServiceOrAdd ? 'NONE' : (formData.fulfillmentStation || 'SOFT');
  const priceMissing = formData.price === '' || formData.price === null || formData.price === undefined || !(parseFloat(formData.price) > 0);
  const isEffectiveDraft = Boolean(formData.isDraft || priceMissing);

  return (
    <div className="flex flex-col h-full min-h-0 max-w-4xl mx-auto w-full">
      <div
        {...formDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 pb-6 cursor-grab active:cursor-grabbing"
      >
        <form onSubmit={onSave} className="flex flex-col gap-6">
          <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm mt-2 shrink-0">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3">
              <Coffee size={16} className="text-accent" /> Detalhes do Produto
            </h3>

            <div className="flex flex-col xl:flex-row items-start gap-8">
              <div className="flex flex-col gap-2 shrink-0">
                <label className="text-xs font-semibold text-ink-muted">Imagem de Capa</label>
                <div data-no-drag="true" onClick={() => fileInputRef.current?.click()} className="w-36 h-36 rounded-2xl border-2 border-dashed border-solid-border-strong bg-solid-panel hover:bg-solid-border flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors overflow-hidden relative group">
                  {formData.imageBase64 ? (
                    <>
                      <img src={formData.imageBase64} alt="Preview" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Camera size={20} className="text-white" />
                      </div>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        title="Remover imagem"
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 hover:bg-danger text-white flex items-center justify-center z-10 transition-colors cursor-pointer"
                      >
                        <X size={14} strokeWidth={2.5} />
                      </button>
                    </>
                  ) : (
                    <>
                      <Camera size={24} className="opacity-40 text-ink" />
                      <span className="text-[10px] text-ink-muted font-bold px-4 text-center">Clique para enviar</span>
                    </>
                  )}
                </div>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" ref={fileInputRef} onChange={handlePhotoUpload} className="hidden" />
              </div>

              <div className="flex-1 w-full flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted">Nome do Produto</label>
                  <input type="text" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Cuba Libre" className="pos-input font-semibold" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <MenuCustomSelect label="Grupo Principal" value={formData.group} options={groupOptions} onChange={setGroup} />
                  <MenuCustomSelect label="Categoria" value={formData.category} options={categoryOptions} onChange={(v) => setFormData({ ...formData, category: v })} />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted">Descrição Breve (Cardápio Digital)</label>
                  <textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Ex: Rum carta blanca, cola gelada e toque de limão." className="pos-input h-15! py-3! resize-none" />
                </div>

                <div className="flex flex-col gap-2 mt-2">
                  <label className="text-xs font-semibold text-ink-muted">Ingredientes Exibidos ao Cliente (Opcional)</label>
                  <div className="flex flex-col gap-2">
                    {formData.ingredients.map((ing, idx) => (
                      <IngredientAutocomplete key={idx} value={ing} onChange={(val) => updateIngredient(idx, val)} onRemove={() => removeIngredient(idx)} stockItems={stockItems} />
                    ))}
                    <button type="button" onClick={addIngredient} className="btn-secondary w-fit mt-1 bg-solid-card! border border-solid-border hover:border-accent! hover:text-accent shadow-sm"><Plus size={14} /> Adicionar Ingrediente Visual</button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 mt-4 p-5 bg-warning-soft border border-warning/30 rounded-2xl shadow-sm">
                  <label className="text-xs font-bold text-warning flex items-center gap-1.5"><AlertTriangle size={14} strokeWidth={2.5} /> Alertas para Alérgicos</label>
                  <textarea value={formData.allergyAlert} onChange={(e) => setFormData({ ...formData, allergyAlert: e.target.value })} placeholder="Ex: Contém lactose, amendoim, glúten ou traços de crustáceos." className="pos-input h-17.5! py-3! resize-none bg-solid-card! border-warning/30! focus:border-warning! text-ink" />
                </div>
              </div>
            </div>
          </div>

          <div className="surface-solid rounded-3xl p-6 flex flex-col gap-4 shadow-sm shrink-0">
            <div className="flex flex-col gap-1 border-b border-solid-border pb-3">
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <Tablet size={16} className="text-accent" /> Estação de Atendimento & Receita do Barman
              </h3>
              <p className="text-[11px] text-ink-muted">
                Defina para qual tablet o pedido será enviado quando o cliente solicitar no autoatendimento.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {FULFILLMENT_STATIONS.map((station) => {
                const isSelected = activeStation === station.value;
                const isDisabled = isServiceOrAdd && station.value !== 'NONE';
                return (
                  <button
                    key={station.value}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => setFormData({ ...formData, fulfillmentStation: station.value })}
                    className={`p-4 rounded-2xl flex flex-col gap-1 text-left border-2 transition-all ${
                      isDisabled
                        ? 'bg-solid-panel border-transparent opacity-40 cursor-not-allowed'
                        : isSelected
                          ? 'bg-accent-soft/40 border-accent shadow-sm cursor-pointer'
                          : 'bg-solid-card border-solid-border-strong hover:border-ink/30 cursor-pointer'
                    }`}
                  >
                    <span className={`text-xs font-bold ${isSelected ? 'text-accent' : 'text-ink'}`}>{station.title}</span>
                    <span className="text-[11px] text-ink-muted leading-snug">{station.subtitle}</span>
                  </button>
                );
              })}
            </div>

            {activeStation === 'PREP' && (
              <div className="flex flex-col gap-2 pt-2 animate-in fade-in slide-in-from-top-2 duration-200">
                <label className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <BookOpen size={14} className="text-accent" /> Modo de Preparo (Passo a Passo para o Barman)
                </label>
                <textarea
                  value={formData.preparationMethod || ''}
                  onChange={(e) => setFormData({ ...formData, preparationMethod: e.target.value })}
                  placeholder={'Ex:\n1. Encha um copo longo com gelo em cubo.\n2. Adicione 50ml de rum e esprema meio limão.\n3. Complete com cola gelada e finalize com rodela de limão.'}
                  className="pos-input min-h-28! py-3! resize-y leading-relaxed"
                />
                <span className="text-[11px] text-ink-muted">
                  Ao tocar em detalhar no tablet do barman, esta receita será exibida junto com os insumos e quantidades da Ficha Técnica abaixo.
                </span>
              </div>
            )}
          </div>

          <div className="surface-solid rounded-3xl p-6 flex flex-col gap-4 shadow-sm shrink-0">
            <div className="flex flex-col gap-1 border-b border-solid-border pb-3">
              <h3 className="text-sm font-bold text-ink flex items-center gap-2"><Layers size={16} className="text-accent" /> Ficha Técnica de Estoque (Baixa Automática)</h3>
              <p className="text-[11px] text-ink-muted">Defina quanto de cada insumo será descontado do estoque a cada venda.</p>
            </div>
            <div className="flex flex-col gap-2.5">
              {stockComponents.map((comp, idx) => (
                <StockComponentRow key={idx} component={comp} onChange={(updated) => updateStockComponent(idx, updated)} onRemove={() => removeStockComponent(idx)} stockItems={stockItems} />
              ))}
              <button type="button" onClick={addStockComponent} disabled={stockItems.length === 0} className="btn-secondary w-fit mt-1 bg-solid-card! border border-solid-border hover:border-accent! hover:text-accent shadow-sm disabled:opacity-50">
                <Plus size={14} /> {stockItems.length === 0 ? 'Cadastre insumos no Estoque primeiro' : 'Vincular Insumo para Baixa'}
              </button>
            </div>
          </div>

          <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-solid-border pb-3">
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <DollarSign size={16} className="text-success" /> Tabela de Preços & Disponibilidade
              </h3>
              <label className="flex items-center gap-2 text-xs font-bold text-warning cursor-pointer">
                <input
                  type="checkbox"
                  checked={isEffectiveDraft}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      isDraft: e.target.checked,
                      isAvailable: e.target.checked ? false : prev.isAvailable
                    }))
                  }
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
                <span>Salvar como rascunho (indisponível no PDV)</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted">Valor Padrão (PDV) — vazio = rascunho</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 opacity-50 font-bold text-sm">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formData.price}
                    onChange={(e) => handleMoneyInput('price', e.target.value)}
                    placeholder="Opcional em rascunho"
                    className="pos-input pl-10! pr-4! tabular-nums font-bold text-[15px]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-success flex items-center gap-1.5"><Tag size={12} /> Preço Promocional / VIP (Opcional)</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 opacity-50 font-bold text-sm">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formData.vipPrice}
                    onChange={(e) => handleMoneyInput('vipPrice', e.target.value)}
                    placeholder="0.00"
                    className="pos-input pl-10! pr-4! tabular-nums font-bold border-success/40 bg-success-soft focus:border-success text-[15px]"
                  />
                </div>
              </div>
            </div>

            {isEffectiveDraft ? (
              <div className="px-4 py-3 rounded-2xl bg-warning-soft/45 border border-warning/35 text-xs font-semibold text-ink flex items-start gap-2.5">
                <AlertTriangle size={15} className="text-warning shrink-0 mt-0.5" />
                <span>
                  Este produto será salvo como <strong>Rascunho (indisponível)</strong> e não aparecerá para venda no PDV nem no autoatendimento até que o preço seja definido e o rascunho seja desmarcado.
                </span>
              </div>
            ) : (
              <label className="flex items-center gap-2 text-xs font-bold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.isAvailable)}
                  onChange={(e) => setFormData((prev) => ({ ...prev, isAvailable: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
                <span>Disponível imediatamente para venda no PDV e autoatendimento</span>
              </label>
            )}
          </div>

          {error && (
            <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-xs font-bold shrink-0">
              {error}
            </div>
          )}
        </form>
      </div>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button type="button" onClick={onSave} disabled={isPending} className="btn-primary flex-1 shadow-lg disabled:opacity-50 h-12! text-[15px] cursor-pointer">
          {isPending
            ? <Loader2 size={18} className="animate-spin" />
            : isEffectiveDraft
              ? (formData.id ? 'Salvar Rascunho' : 'Cadastrar como Rascunho')
              : (formData.id ? 'Salvar Alterações' : 'Cadastrar Produto')}
        </button>
      </div>
    </div>
  );
}
