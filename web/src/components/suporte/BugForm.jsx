import { useId, useRef, useState, useEffect } from 'react';
import { Loader2, Camera, ChevronDown, X } from 'lucide-react';
import { TICKET_SUBJECTS } from './useSupport';

function CustomSelect({ label, value, options, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef(null);
  const listRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => {
    drag.current.isDown = false;
    if (listRef.current) listRef.current.style.cursor = 'auto';
  };
  const handlePointerUp = () => {
    drag.current.isDown = false;
    if (listRef.current) listRef.current.style.cursor = 'auto';
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const handleOptionClick = (val, e) => {
    if (drag.current.dragged) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    onChange(val);
    setIsOpen(false);
  };

  const selectedOption = options.find((o) => o.value === value);

  return (
    <div className="flex flex-col gap-1.5 relative" ref={ref} data-bug-select-open={isOpen || undefined} onKeyDown={(event) => {
      if (event.key !== "Escape" || !isOpen) return;
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      ref.current?.querySelector("button")?.focus();
    }}>
      <label className="text-xs font-semibold text-ink-muted pointer-events-none">{label}</label>
      <button
        type="button"
        aria-expanded={isOpen} aria-label={label + ": " + (selectedOption?.label || "Selecione")}
        onClick={() => setIsOpen(!isOpen)}
        className={`select-trigger w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer ${isOpen ? 'border-accent bg-solid-panel' : ''}`}
      >
        <span className="truncate pr-2">{selectedOption ? selectedOption.label : 'Selecione...'}</span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
      </button>
      {isOpen && (
        <div
          ref={listRef}
          data-scroll-grab="legacy" onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
          onPointerUp={handlePointerUp}
          onPointerMove={handlePointerMove}
          className="dropdown-content no-scrollbar z-50"
        >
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

export function BugForm({ formData, setFormData, onSave, isPending, error }) {
  const formId = useId();
  const fileInputRef = useRef(null);
  const formScrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, button, select, textarea, .dropdown-content')) return;

    drag.current.isDown = true;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = formScrollRef.current.scrollTop;
    formScrollRef.current.style.cursor = 'grabbing';
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePointerUp = (e) => {
    if (!drag.current.isDown) return;
    drag.current.isDown = false;
    if (formScrollRef.current) formScrollRef.current.style.cursor = 'grab';
    e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    formScrollRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => setFormData((prev) => ({ ...prev, imageBase64: event.target.result }));
    reader.readAsDataURL(file);
  };

  const isFormValid = Boolean(formData.title?.trim() && formData.description?.trim());

  return (
    <div className="bug-form-layout flex flex-col h-full min-h-0 max-w-4xl mx-auto w-full">
      <div
        ref={formScrollRef}
        data-scroll-grab="legacy" onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerMove={handlePointerMove}
        className="bug-form-scroll flex-1 flex flex-col gap-6 overflow-y-auto no-scrollbar px-2 pb-32 cursor-grab active:cursor-grabbing"
      >

        <div className="bug-form-card surface-solid rounded-3xl p-6 flex flex-col xl:flex-row gap-6 shadow-sm shrink-0 mt-2">

          <div className="bug-photo-field flex flex-col gap-2 shrink-0">
            <label className="text-xs font-semibold text-ink-muted pointer-events-none">Captura de tela</label>
            <div className="bug-photo-box relative w-28 h-28">
              <button type="button" aria-label={formData.imageBase64 ? "Trocar captura" : "Anexar captura"}
                onClick={() => fileInputRef.current?.click()}
                className={`bug-photo-button w-full h-full rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors overflow-hidden relative group ${formData.imageBase64 ? 'border border-solid-border-strong bg-solid-panel' : 'border-2 border-dashed border-solid-border-strong bg-solid-panel hover:bg-solid-border'}`}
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
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">Anexar</span>
                  </div>
                )}
              </button>
              {formData.imageBase64 && (
                <button
                  type="button" aria-label="Remover captura"
                  onClick={() => setFormData((prev) => ({ ...prev, imageBase64: null }))}
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-danger text-white flex items-center justify-center shadow-md cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <input type="file" accept="image/*" ref={fileInputRef} onChange={handlePhotoUpload} className="hidden" />
          </div>

          <div className="bug-form-fields flex-1 w-full flex flex-col gap-4 relative z-10">
            <div className="w-full md:w-1/2 relative z-30">
              <CustomSelect
                label="Categoria"
                value={formData.subject}
                options={TICKET_SUBJECTS}
                onChange={(val) => setFormData({ ...formData, subject: val })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${formId}-title`} className="text-xs font-semibold text-ink-muted">Título</label>
              <input
                type="text" id={`${formId}-title`}
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Ex: Erro ao fechar caixa"
                className="pos-input font-bold text-[15px] relative z-10"
              />
            </div>
            <div className="flex flex-col gap-1.5 flex-1">
              <label htmlFor={`${formId}-description`} className="text-xs font-semibold text-ink-muted">Descrição</label>
              <textarea id={`${formId}-description`}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="O que aconteceu?"
                className="pos-input h-32 py-3 resize-none font-medium leading-relaxed relative z-10"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-xs font-bold">
            {error}
          </div>
        )}
      </div>

      <div className="bug-form-action shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button
          type="button"
          onClick={onSave}
          disabled={isPending || !isFormValid}
          className="btn-primary flex-1 shadow-lg h-12! text-[15px] disabled:opacity-50 cursor-pointer"
        >
          {isPending ? <Loader2 size={18} className="animate-spin" /> : 'Abrir Chamado'}
        </button>
      </div>
    </div>
  );
}