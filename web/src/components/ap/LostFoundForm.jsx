import { useRef, useState, useEffect } from 'react';
import { Loader2, IdCard, Glasses, Camera, ChevronDown } from 'lucide-react';
import { DOC_TYPES } from './useLostFound';

function CustomSelect({ label, value, options, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleOptionClick = (val, e) => {
    e.preventDefault();
    e.stopPropagation();
    onChange(val);
    setIsOpen(false);
  };

  const selectedOption = options.find((o) => o.value === value);

  return (
    <div className="flex flex-col gap-1.5 relative" ref={ref}>
      <label className="text-xs font-semibold text-ink-muted pointer-events-none">{label}</label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`select-trigger w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer ${isOpen ? 'border-accent bg-solid-panel' : ''}`}
      >
        <span className="truncate pr-2">{selectedOption ? selectedOption.label : 'Selecione...'}</span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
      </button>
      {isOpen && (
        <div ref={listRef} className="dropdown-content no-scrollbar z-50">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={(e) => handleOptionClick(opt.value, e)}
              className={`dropdown-item ${value === opt.value ? 'active' : ''}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function LostFoundForm({ formData, setFormData, onSave, isPending, error }) {
  const fileInputRef = useRef(null);
  const isDoc = formData.type === 'document';

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => setFormData((prev) => ({ ...prev, imageBase64: event.target.result }));
    reader.readAsDataURL(file);
  };

  const isFormValid = isDoc
    ? Boolean(formData.docName?.trim() && formData.docType)
    : Boolean(formData.objName?.trim() && formData.objColor?.trim());

  return (
    <div className="flex flex-col h-full min-h-0 max-w-4xl mx-auto w-full">
      <div className="flex-1 flex flex-col gap-6 overflow-y-auto no-scrollbar px-2 pb-32">

        <div className="flex gap-4 mb-2 shrink-0">
          <button
            type="button"
            onClick={() => setFormData({ ...formData, type: 'document' })}
            className={`flex-1 h-14 rounded-2xl border transition-all cursor-pointer flex items-center justify-center gap-2 text-[14px] font-bold ${
              isDoc
                ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
            }`}
          >
            <IdCard size={20} /> Documentos e Cartões
          </button>
          <button
            type="button"
            onClick={() => setFormData({ ...formData, type: 'object' })}
            className={`flex-1 h-14 rounded-2xl border transition-all cursor-pointer flex items-center justify-center gap-2 text-[14px] font-bold ${
              !isDoc
                ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
            }`}
          >
            <Glasses size={20} /> Objetos Pessoais
          </button>
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col xl:flex-row gap-6 shadow-sm shrink-0">

          <div className="flex flex-col gap-2 shrink-0">
            <label className="text-xs font-semibold text-ink-muted pointer-events-none">Foto de Identificação</label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className={`w-28 h-28 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors overflow-hidden relative group ${
                formData.imageBase64
                  ? 'border border-solid-border-strong bg-solid-panel'
                  : 'border-2 border-dashed border-solid-border-strong bg-solid-panel hover:bg-solid-border'
              }`}
            >
              {formData.imageBase64 ? (
                <>
                  <img src={formData.imageBase64} alt="Preview" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Camera size={20} className="text-white" />
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-1 text-ink-muted">
                  <Camera size={24} className="opacity-60" />
                  <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">Fotografar</span>
                </div>
              )}
            </div>
            <input type="file" accept="image/*" ref={fileInputRef} onChange={handlePhotoUpload} className="hidden" />
          </div>

          <div className="flex-1 w-full flex flex-col gap-4 relative z-10">

            {isDoc ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted pointer-events-none">Nome Impresso no Documento</label>
                    <input
                      type="text"
                      value={formData.docName || ''}
                      onChange={(e) => setFormData({ ...formData, docName: e.target.value })}
                      placeholder="Ex: Maria Oliveira"
                      className="pos-input font-bold text-[15px]"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted pointer-events-none">Número de Identificação / Final do Cartão</label>
                    <input
                      type="text"
                      value={formData.docNumber || ''}
                      onChange={(e) => setFormData({ ...formData, docNumber: e.target.value })}
                      placeholder="Ex: Final 4821"
                      className="pos-input font-semibold tabular-nums"
                    />
                  </div>
                </div>
                <div className="w-full md:w-1/2 relative z-30">
                  <CustomSelect
                    label="Tipo de Documento"
                    value={formData.docType}
                    options={DOC_TYPES}
                    onChange={(val) => setFormData({ ...formData, docType: val })}
                  />
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Nome do Objeto Perdido</label>
                  <input
                    type="text"
                    value={formData.objName || ''}
                    onChange={(e) => setFormData({ ...formData, objName: e.target.value })}
                    placeholder="Ex: Óculos de Sol, Casaco"
                    className="pos-input font-bold text-[15px]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Cor Predominante / Detalhes</label>
                  <input
                    type="text"
                    value={formData.objColor || ''}
                    onChange={(e) => setFormData({ ...formData, objColor: e.target.value })}
                    placeholder="Ex: Preto com detalhes dourados"
                    className="pos-input font-semibold"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Data em que foi encontrado</label>
                <input
                  type="date"
                  value={formData.dateFound || ''}
                  onChange={(e) => setFormData({ ...formData, dateFound: e.target.value })}
                  className="pos-input h-10 text-[13px] font-bold tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Quem encontrou/entregou? (Opcional)</label>
                <input
                  type="text"
                  value={formData.foundBy || ''}
                  onChange={(e) => setFormData({ ...formData, foundBy: e.target.value })}
                  placeholder="Ex: João (Segurança)"
                  className="pos-input h-10 text-[13px] font-semibold"
                />
              </div>
            </div>

          </div>
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-xs font-bold">
            {error}
          </div>
        )}
      </div>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button
          type="button"
          onClick={onSave}
          disabled={isPending || !isFormValid}
          className="btn-primary flex-1 shadow-lg h-12! text-[15px] disabled:opacity-50"
        >
          {isPending ? <Loader2 size={18} className="animate-spin" /> : formData.id ? 'Salvar Alterações' : 'Registrar Achado no Sistema'}
        </button>
      </div>
    </div>
  );
}