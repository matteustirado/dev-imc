import { useRef } from 'react';
import { Camera, CalendarClock, DollarSign, Loader2 } from 'lucide-react';

const applyMask = (value, maskType) => {
  if (maskType === 'date') {
    return value.replace(/\D/g, '')
      .replace(/(\d{2})(\d)/, '$1/$2')
      .replace(/(\d{2})(\d)/, '$1/$2')
      .replace(/(\/\d{4})\d+?$/, '$1');
  }
  if (maskType === 'phone') {
    return value.replace(/\D/g, '')
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4,5})(\d{4})$/, '$1-$2');
  }
  return value;
};

const sanitizeDecimal = (value) => {
  const normalized = String(value).replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
};

export function TeamFreelaForm({ formData, setFormData, error, onSave, isPending, sectorOptions }) {
  const fileInputRef = useRef(null);

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => setFormData((prev) => ({ ...prev, avatarBase64: event.target.result }));
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col h-full min-h-0 relative max-w-4xl mx-auto w-full">
      <form onSubmit={onSave} className="flex-1 flex flex-col gap-6 overflow-y-auto no-scrollbar px-2 pb-6">

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm mt-2">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <CalendarClock size={16} className="text-accent" /> Agendar Freelancer
          </h3>

          <div className="flex flex-col xl:flex-row items-start gap-8">
            <div className="flex flex-col gap-2 shrink-0">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Foto (Opcional)</label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="w-32 h-32 rounded-2xl border-2 border-dashed border-solid-border-strong bg-solid-panel hover:bg-solid-border flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors overflow-hidden relative group"
              >
                {formData.avatarBase64 ? (
                  <>
                    <img src={formData.avatarBase64} alt="Preview" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Camera size={20} className="text-white" />
                    </div>
                  </>
                ) : (
                  <Camera size={24} className="opacity-40 text-ink" />
                )}
              </div>
              <input type="file" accept="image/*" ref={fileInputRef} onChange={handlePhotoUpload} className="hidden" />
            </div>

            <div className="flex-1 w-full flex flex-col gap-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted">Nome do Freelancer</label>
                  <input type="text" required value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Carlos Oliveira" className="pos-input font-semibold" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted">WhatsApp</label>
                  <input type="text" value={formData.whatsapp || ''} onChange={(e) => setFormData({ ...formData, whatsapp: applyMask(e.target.value, 'phone') })} placeholder="(00) 00000-0000" maxLength={15} className="pos-input font-semibold tabular-nums" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted">Data Base</label>
                  <input type="text" required value={formData.date || ''} onChange={(e) => setFormData({ ...formData, date: applyMask(e.target.value, 'date') })} placeholder="DD/MM/AAAA" maxLength={10} className="pos-input font-semibold tabular-nums" />
                </div>
                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label className="text-xs font-semibold text-ink-muted">Horário Combinado</label>
                  <input type="text" required value={formData.shift || ''} onChange={(e) => setFormData({ ...formData, shift: e.target.value })} placeholder="Ex: Sábado - 22h às 06h" className="pos-input font-semibold" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted">Setor Designado</label>
                  <select value={formData.sector || 'Recepção'} onChange={(e) => setFormData({ ...formData, sector: e.target.value })} className="pos-input font-semibold cursor-pointer">
                    {sectorOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-success flex items-center gap-1.5">
                    <DollarSign size={14} /> Valor da Diária (R$)
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 opacity-60 font-bold text-sm text-success">R$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={formData.dailyRate || ''}
                      onChange={(e) => setFormData((prev) => ({ ...prev, dailyRate: sanitizeDecimal(e.target.value) }))}
                      placeholder="0.00"
                      className="pos-input pl-10! tabular-nums font-bold border-success/40 bg-success-soft focus:border-success text-[15px]"
                    />
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-sm font-semibold flex items-center gap-2 mt-2">
            {error}
          </div>
        )}
      </form>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button
          type="button"
          onClick={onSave}
          disabled={isPending}
          className="btn-primary flex-1 shadow-lg disabled:opacity-50 h-12! text-[15px]"
        >
          {isPending ? <Loader2 size={18} className="animate-spin" /> : formData.id ? 'Salvar Edição' : 'Agendar Freelancer'}
        </button>
      </div>
    </div>
  );
}