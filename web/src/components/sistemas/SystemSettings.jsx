import { useId, useRef, useState } from 'react';
import { Plus, X, AlertTriangle, Camera, CalendarDays, Clock, Sparkles } from 'lucide-react';
import { WEEK_DAYS } from './useSystem';

function ToggleSwitch({ checked, onChange, label, desc, danger }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="w-full text-left flex items-center justify-between p-4 bg-solid-card border border-solid-border-strong rounded-2xl cursor-pointer hover:border-ink/30 transition-colors">
      <div className="flex flex-col flex-1 pr-6">
        <span className={`text-[14px] font-bold ${danger && checked ? 'text-danger' : 'text-ink'}`}>{label}</span>
        {desc && <span className="text-[11px] text-ink-muted mt-0.5 leading-snug">{desc}</span>}
      </div>
      <div className={`w-11 h-6 rounded-full flex items-center p-0.5 transition-colors shrink-0 border-2 ${checked ? (danger ? 'bg-danger border-danger' : 'bg-success border-success') : 'bg-transparent border-ink'}`}>
        <div className={`w-4 h-4 rounded-full transition-transform shadow-sm ${checked ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink'}`} />
      </div>
    </button>
  );
}

function isOvernightRange(start, end) {
  if (!start || !end) return false;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(eh)) return false;
  return sh * 60 + sm > eh * 60 + em;
}

function formatMinutesEquivalence(rawMinutes) {
  const mins = parseInt(String(rawMinutes || ''), 10);
  if (!Number.isFinite(mins) || mins <= 0) return '';
  if (mins < 60) return `(${mins} min)`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `(${hours}h ${rem}min)` : `(${hours}h)`;
}

export function SystemSettings({ formData, setFormData, activeTab }) {
  const logoInputRef = useRef(null);
  const addressId = useId();
  const [logoError, setLogoError] = useState('');
  const logoReadRef = useRef(0);
  const scrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, button, select, textarea')) return;

    drag.current.isDown = true;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = scrollRef.current.scrollTop;
    scrollRef.current.style.cursor = 'grabbing';
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e) => {
    if (!drag.current.isDown) return;
    drag.current.isDown = false;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grab';
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    scrollRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const request = ++logoReadRef.current;
    setLogoError('');
    const format = file.type ? /^image\/(png|jpe?g|webp|gif)$/i.test(file.type) : /\.(png|jpe?g|webp|gif)$/i.test(file.name);
    if (!format || !file.size || file.size > 5 * 1024 * 1024) {
      setLogoError('Escolha um PNG, JPG, WebP ou GIF de até 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => { if (logoReadRef.current === request) setLogoError('Não foi possível ler a imagem.'); };
    reader.onload = async () => {
      const value = file.type ? reader.result : reader.result.replace('application/octet-stream', /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : 'image/' + file.name.split('.').at(-1).toLowerCase());
      const image = new Image();
      image.src = value;
      try {
        await image.decode();
        if (logoReadRef.current !== request) return;
        setFormData((prev) => ({ ...prev, companyLogoBase64: value }));
      } catch {
        if (logoReadRef.current === request) setLogoError('Não foi possível abrir a imagem.');
      }
    };
    reader.readAsDataURL(file);
  };

  const [addressLine1 = '', addressLine2 = ''] = (formData.address || '').replace(/\r\n?/g, '\n').split('\n');
  const updateAddress = (first, second) => setFormData((prev) => ({ ...prev, address: second ? first + '\n' + second : first }));
  const scheduleRules = formData.scheduleRules || [];
  const holidayWindows = formData.holidayWindows || [];
  const holidayDates = formData.holidayDates || [];

  const addScheduleRule = () =>
    setFormData((p) => ({
      ...p,
      scheduleRules: [
        ...(p.scheduleRules || []),
        {
          id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: '',
          weekdays: ['SEG', 'TER', 'QUA'],
          start: '06:00',
          end: '14:59',
          price: ''
        }
      ]
    }));

  const removeScheduleRule = (id) =>
    setFormData((p) => ({
      ...p,
      scheduleRules: (p.scheduleRules || []).filter((r) => r.id !== id)
    }));

  const updateScheduleRule = (id, field, val) =>
    setFormData((p) => ({
      ...p,
      scheduleRules: (p.scheduleRules || []).map((r) => (r.id === id ? { ...r, [field]: val } : r))
    }));

  const toggleScheduleDay = (ruleId, dayKey) =>
    setFormData((p) => ({
      ...p,
      scheduleRules: (p.scheduleRules || []).map((r) => {
        if (r.id !== ruleId) return r;
        const current = r.weekdays || [];
        const next = current.includes(dayKey)
          ? current.filter((d) => d !== dayKey)
          : [...current, dayKey];
        return { ...r, weekdays: next };
      })
    }));

  const addHolidayWindow = () =>
    setFormData((p) => ({
      ...p,
      holidayWindows: [
        ...(p.holidayWindows || []),
        {
          id: `hw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          start: '06:00',
          end: '14:59',
          price: ''
        }
      ]
    }));

  const removeHolidayWindow = (id) =>
    setFormData((p) => ({
      ...p,
      holidayWindows: (p.holidayWindows || []).filter((w) => w.id !== id)
    }));

  const updateHolidayWindow = (id, field, val) =>
    setFormData((p) => ({
      ...p,
      holidayWindows: (p.holidayWindows || []).map((w) => (w.id === id ? { ...w, [field]: val } : w))
    }));

  const addHolidayDate = () =>
    setFormData((p) => ({
      ...p,
      holidayDates: [
        ...(p.holidayDates || []),
        {
          id: `hd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: '',
          name: ''
        }
      ]
    }));

  const removeHolidayDate = (id) =>
    setFormData((p) => ({
      ...p,
      holidayDates: (p.holidayDates || []).filter((d) => d.id !== id)
    }));

  const updateHolidayDate = (id, field, val) =>
    setFormData((p) => ({
      ...p,
      holidayDates: (p.holidayDates || []).map((d) => (d.id === id ? { ...d, [field]: val } : d))
    }));

  const returnEquivalence = formatMinutesEquivalence(formData.returnTimeLimit);

  return (
    <div className="flex-1 flex flex-col h-full relative animate-in fade-in duration-300">
      <div
        ref={scrollRef}
        data-scroll-grab="legacy" onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerMove={handlePointerMove}
        className="flex-1 overflow-y-auto no-scrollbar pb-32 cursor-grab active:cursor-grabbing px-1 pt-2"
      >
        <div className="flex flex-col gap-6 w-full">

          {activeTab === 'general' && (
            <div className="surface-solid rounded-3xl p-6 flex flex-col xl:flex-row gap-8 shadow-sm">
              <div className="flex flex-col gap-2 shrink-0">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Logo Oficial do Clube</label>
                <button type="button" aria-label="Selecionar logo da empresa" onClick={() => logoInputRef.current?.click()} className={`w-32 h-32 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors overflow-hidden relative group ${formData.companyLogoBase64 ? 'border border-solid-border-strong bg-solid-panel' : 'border-2 border-dashed border-solid-border-strong bg-solid-panel hover:bg-solid-border'}`}>
                  {formData.companyLogoBase64 ? (
                    <>
                      <img src={formData.companyLogoBase64} alt="Logo Preview" className="w-full h-full object-contain p-2" />
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"><Camera size={20} className="text-white" /></div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-ink-muted">
                      <Camera size={24} className="opacity-60" />
                      <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">Upload</span>
                    </div>
                  )}
                </button>
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif" ref={logoInputRef} onChange={handleLogoUpload} className="hidden" />
                {logoError && <p role="alert" className="max-w-40 text-xs text-danger">{logoError}</p>}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 flex-1 relative z-10">
                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label className="text-[11px] font-bold uppercase text-ink-muted pointer-events-none">Razão Social / Nome Fantasia</label>
                  <input type="text" value={formData.companyName} onChange={(e) => setFormData({ ...formData, companyName: e.target.value })} className="pos-input font-bold" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-bold uppercase text-ink-muted pointer-events-none">CNPJ</label>
                  <input type="text" value={formData.cnpj} onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })} className="pos-input font-semibold tabular-nums" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-bold uppercase text-ink-muted pointer-events-none">Telefone de Contato</label>
                  <input type="text" value={formData.contactPhone} onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })} className="pos-input font-semibold tabular-nums" />
                </div>
                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor={addressId + '-1'} className="text-[11px] font-bold uppercase text-ink-muted">Endereço do comprovante</label>
                  <input id={addressId + '-1'} type="text" value={addressLine1} maxLength={Math.max(0, 191 - (addressLine2 ? addressLine2.length + 1 : 0))}
                    onChange={(event) => updateAddress(event.target.value, addressLine2)} placeholder="Rua, número e complemento" className="pos-input font-semibold" />
                  <input aria-label="Endereço, linha 2" type="text" value={addressLine2} maxLength={Math.max(0, 190 - addressLine1.length)}
                    onChange={(event) => updateAddress(addressLine1, event.target.value)} placeholder="Bairro, cidade, UF e CEP" className="pos-input font-semibold" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pricing' && (
            <div className="flex flex-col gap-6 relative z-10">

              <div className={`p-6 rounded-3xl border-2 transition-colors shadow-sm ${formData.immediateDiscountActive ? 'border-success bg-success' : 'border-solid-border-strong bg-solid-card'}`}>
                <div className="flex items-start justify-between mb-4">
                  <div className="flex flex-col flex-1 pr-6">
                    <h3 className={`text-[15px] font-bold flex items-center gap-2 ${formData.immediateDiscountActive ? 'text-white' : 'text-ink'}`}>
                      <AlertTriangle size={18} /> Desconto Imediato (Lote Promocional)
                    </h3>
                    <p className={`text-[12px] mt-1 pointer-events-none ${formData.immediateDiscountActive ? 'text-white/80' : 'text-ink-muted'}`}>
                      Aplica redução percentual sobre a tarifa vigente (semanal ou feriado). Útil para promoções relâmpago.
                    </p>
                  </div>
                  <button type="button" onClick={() => setFormData({ ...formData, immediateDiscountActive: !formData.immediateDiscountActive })} className={`w-11 h-6 rounded-full flex items-center p-0.5 transition-colors cursor-pointer shrink-0 border-2 ${formData.immediateDiscountActive ? 'bg-white/30 border-white' : 'bg-transparent border-ink'}`}>
                    <div className={`w-4 h-4 rounded-full transition-transform shadow-sm ${formData.immediateDiscountActive ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink'}`} />
                  </button>
                </div>
                {formData.immediateDiscountActive && (
                  <div className="flex items-center gap-3 mt-2 animate-in fade-in slide-in-from-top-2">
                    <span className="text-[12px] font-bold uppercase text-white pointer-events-none">Derrubar preço em:</span>
                    <div className="relative">
                      <input type="number" min="0" max="100" value={formData.immediateDiscountValue} onChange={(e) => setFormData({ ...formData, immediateDiscountValue: e.target.value })} className="pos-input w-24 h-10 font-bold tabular-nums pr-8 bg-white/20 border-white/30 text-white placeholder-white/60 focus:border-white focus:ring-1 focus:ring-white/50" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-white/80 pointer-events-none">%</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm border border-solid-border">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-solid-border pb-4">
                  <div className="flex flex-col">
                    <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                      <Clock size={16} className="text-accent" /> Tabela Semanal (Dias da Semana + Horário)
                    </h3>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      Segue o dia atual a partir das 00:00. Faixas como 15:00 às 05:59 cobrem automaticamente a madrugada do próprio dia.
                    </p>
                  </div>
                  <button type="button" onClick={addScheduleRule} className="btn-secondary h-9! px-3.5! text-xs! cursor-pointer">
                    <Plus size={14} /> Nova Regra
                  </button>
                </div>

                {scheduleRules.length === 0 ? (
                  <div className="py-8 text-center text-xs font-semibold text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
                    Nenhuma regra semanal cadastrada. Clique em <strong>Nova Regra</strong> para definir dias, horários e valores.
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {scheduleRules.map((rule) => {
                      const overnight = isOvernightRange(rule.start, rule.end);
                      return (
                        <div key={rule.id} className="p-4 bg-solid-card border border-solid-border-strong rounded-2xl flex flex-col gap-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {WEEK_DAYS.map((day) => {
                                const selected = (rule.weekdays || []).includes(day.key);
                                return (
                                  <button
                                    key={day.key}
                                    type="button"
                                    onClick={() => toggleScheduleDay(rule.id, day.key)}
                                    className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                      selected
                                        ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-sm'
                                        : 'bg-solid-panel border-solid-border text-ink-muted hover:text-ink'
                                    }`}
                                  >
                                    {day.short}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex items-center gap-2">
                              {overnight && (
                                <span className="px-2.5 py-1 rounded-lg bg-accent-soft text-accent text-[10px] font-bold">
                                  Inclui madrugada
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => removeScheduleRule(rule.id)}
                                className="w-8 h-8 rounded-lg bg-danger-soft text-danger flex items-center justify-center hover:bg-danger hover:text-white transition-colors cursor-pointer"
                                title="Remover regra"
                              >
                                <X size={15} />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr_1fr_140px] gap-3 items-end">
                            <div className="flex flex-col gap-1">
                              <span className="text-[10px] font-bold text-ink-muted uppercase">Rótulo (Opcional)</span>
                              <input
                                type="text"
                                value={rule.name || ''}
                                onChange={(e) => updateScheduleRule(rule.id, 'name', e.target.value)}
                                placeholder="Ex: Seg–Qua Diurno"
                                className="pos-input h-10 text-xs font-semibold"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className="text-[10px] font-bold text-ink-muted uppercase">Hora Início</span>
                              <input
                                type="time"
                                value={rule.start || ''}
                                onChange={(e) => updateScheduleRule(rule.id, 'start', e.target.value)}
                                className="pos-input h-10 text-xs font-bold tabular-nums"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className="text-[10px] font-bold text-ink-muted uppercase">Hora Fim</span>
                              <input
                                type="time"
                                value={rule.end || ''}
                                onChange={(e) => updateScheduleRule(rule.id, 'end', e.target.value)}
                                className="pos-input h-10 text-xs font-bold tabular-nums"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className="text-[10px] font-bold text-ink-muted uppercase">Valor (R$)</span>
                              <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-muted pointer-events-none">R$</span>
                                <input
                                  type="text"
                                  value={rule.price || ''}
                                  onChange={(e) => updateScheduleRule(rule.id, 'price', e.target.value.replace(/[^0-9.,]/g, ''))}
                                  placeholder="0,00"
                                  className="pos-input h-10 pl-8 text-xs font-bold tabular-nums"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="surface-solid rounded-3xl p-6 flex flex-col gap-6 shadow-sm border border-solid-border">
                <div className="flex flex-col border-b border-solid-border pb-4">
                  <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                    <Sparkles size={16} className="text-warning" /> Feriados & Datas Especiais
                  </h3>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    Prioridade máxima. Vale desde as 00:00 do dia listado e se estende pela madrugada do dia seguinte até o fim da faixa noturna (ex: 05:59).
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-ink">Faixas de Horário em Feriados</span>
                    <button type="button" onClick={addHolidayWindow} className="btn-secondary h-8! px-3! text-[11px]! cursor-pointer">
                      <Plus size={14} /> Nova Faixa
                    </button>
                  </div>

                  {holidayWindows.length === 0 ? (
                    <div className="py-6 text-center text-xs font-semibold text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
                      Nenhuma faixa de feriado cadastrada. Ex: 06:00–14:59 (R$ 120,00) e 15:00–05:59 (R$ 150,00).
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {holidayWindows.map((win) => (
                        <div key={win.id} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_150px_40px] gap-3 items-end p-3 bg-solid-card border border-solid-border rounded-xl">
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-ink-muted uppercase">Hora Início</span>
                            <input
                              type="time"
                              value={win.start || ''}
                              onChange={(e) => updateHolidayWindow(win.id, 'start', e.target.value)}
                              className="pos-input h-10 text-xs font-bold tabular-nums"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-ink-muted uppercase">Hora Fim</span>
                            <input
                              type="time"
                              value={win.end || ''}
                              onChange={(e) => updateHolidayWindow(win.id, 'end', e.target.value)}
                              className="pos-input h-10 text-xs font-bold tabular-nums"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-ink-muted uppercase">Valor (R$)</span>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-muted pointer-events-none">R$</span>
                              <input
                                type="text"
                                value={win.price || ''}
                                onChange={(e) => updateHolidayWindow(win.id, 'price', e.target.value.replace(/[^0-9.,]/g, ''))}
                                placeholder="0,00"
                                className="pos-input h-10 pl-8 text-xs font-bold tabular-nums"
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeHolidayWindow(win.id)}
                            className="w-10 h-10 rounded-xl bg-danger-soft text-danger flex items-center justify-center shrink-0 hover:bg-danger hover:text-white transition-colors cursor-pointer"
                            title="Remover faixa"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="h-px bg-solid-border" />

                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-ink flex items-center gap-1.5">
                      <CalendarDays size={14} className="text-warning" /> Lista de Datas de Feriado ({holidayDates.length})
                    </span>
                    <button type="button" onClick={addHolidayDate} className="btn-secondary h-8! px-3! text-[11px]! cursor-pointer">
                      <Plus size={14} /> Adicionar Data
                    </button>
                  </div>

                  {holidayDates.length === 0 ? (
                    <div className="py-6 text-center text-xs font-semibold text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
                      Nenhuma data especial incluída. Adicione datas como Parada LGBT, Carnaval ou feriados locais.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {holidayDates.map((item) => (
                        <div key={item.id} className="flex gap-3 items-end p-3 bg-solid-card border border-solid-border rounded-xl">
                          <div className="flex flex-col gap-1 w-44">
                            <span className="text-[10px] font-bold text-ink-muted uppercase">Data</span>
                            <input
                              type="date"
                              value={item.date || ''}
                              onChange={(e) => updateHolidayDate(item.id, 'date', e.target.value)}
                              className="pos-input h-10 text-xs font-bold tabular-nums"
                            />
                          </div>
                          <div className="flex flex-col gap-1 flex-1">
                            <span className="text-[10px] font-bold text-ink-muted uppercase">Nome do Feriado / Evento</span>
                            <input
                              type="text"
                              value={item.name || ''}
                              onChange={(e) => updateHolidayDate(item.id, 'name', e.target.value)}
                              placeholder="Ex: Parada LGBT, Carnaval, Réveillon..."
                              className="pos-input h-10 text-xs font-semibold"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeHolidayDate(item.id)}
                            className="w-10 h-10 rounded-xl bg-danger-soft text-danger flex items-center justify-center shrink-0 hover:bg-danger hover:text-white transition-colors cursor-pointer"
                            title="Remover data"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="surface-solid rounded-3xl p-6 flex flex-col gap-2 shadow-sm border border-solid-border">
                <label className="text-[12px] font-bold uppercase text-ink pointer-events-none">Tarifa Base de Segurança (Fallback)</label>
                <p className="text-[11px] text-ink-muted mb-2 pointer-events-none">
                  Valor cobrado apenas se o horário atual não corresponder a nenhuma regra semanal ou feriado acima.
                </p>
                <div className="relative w-48">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-ink-muted text-xs pointer-events-none">R$</span>
                  <input
                    type="text"
                    value={formData.basePrice}
                    onChange={(e) => setFormData({ ...formData, basePrice: e.target.value.replace(/[^0-9.,]/g, '') })}
                    placeholder="0,00"
                    className="pos-input w-full h-10 text-xs font-bold pl-8 tabular-nums border-accent focus:border-accent"
                  />
                </div>
              </div>

            </div>
          )}

          {activeTab === 'finance' && (
            <div className="flex flex-col gap-4 relative z-10">
              <div className="flex flex-col gap-3 p-5 bg-solid-card border border-solid-border shadow-sm rounded-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col pointer-events-none flex-1 pr-6"><span className="text-[14px] font-bold text-ink">Multa de Comanda Perdida</span><span className="text-[11px] text-ink-muted">Aplica cobrança automática ao bloquear uma comanda sem devolução.</span></div>
                  <button type="button" onClick={() => setFormData({ ...formData, lostCardFeeActive: !formData.lostCardFeeActive })} className={`w-11 h-6 rounded-full flex items-center p-0.5 transition-colors cursor-pointer shrink-0 border-2 ${formData.lostCardFeeActive ? 'bg-success border-success' : 'bg-transparent border-ink'}`}>
                    <div className={`w-4 h-4 rounded-full transition-transform shadow-sm ${formData.lostCardFeeActive ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink'}`} />
                  </button>
                </div>
                {formData.lostCardFeeActive && (
                  <div className="flex items-center gap-3 pt-2">
                    <span className="text-[11px] font-bold text-ink-muted uppercase pointer-events-none">Valor (R$):</span>
                    <input type="text" value={formData.lostCardFeeValue} onChange={(e) => setFormData({ ...formData, lostCardFeeValue: e.target.value.replace(/[^0-9.,]/g, '') })} placeholder="0,00" className="pos-input w-32 h-9 text-xs font-bold tabular-nums" />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 p-5 bg-solid-card border border-solid-border shadow-sm rounded-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col pointer-events-none flex-1 pr-6"><span className="text-[14px] font-bold text-ink">Limite de Consumo Pré-pago (Teto)</span><span className="text-[11px] text-ink-muted">Bloqueia a comanda no PDV quando atingir um valor, obrigando quitação parcial no caixa.</span></div>
                  <button type="button" onClick={() => setFormData({ ...formData, consumptionLimitActive: !formData.consumptionLimitActive })} className={`w-11 h-6 rounded-full flex items-center p-0.5 transition-colors cursor-pointer shrink-0 border-2 ${formData.consumptionLimitActive ? 'bg-success border-success' : 'bg-transparent border-ink'}`}>
                    <div className={`w-4 h-4 rounded-full transition-transform shadow-sm ${formData.consumptionLimitActive ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink'}`} />
                  </button>
                </div>
                {formData.consumptionLimitActive && (
                  <div className="flex items-center gap-3 pt-2">
                    <span className="text-[11px] font-bold text-ink-muted uppercase pointer-events-none">Teto (R$):</span>
                    <input type="text" value={formData.consumptionLimitValue} onChange={(e) => setFormData({ ...formData, consumptionLimitValue: e.target.value.replace(/[^0-9.,]/g, '') })} placeholder="0,00" className="pos-input w-32 h-9 text-xs font-bold tabular-nums" />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 p-5 bg-solid-card border border-solid-border shadow-sm rounded-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col pointer-events-none flex-1 pr-6"><span className="text-[14px] font-bold text-ink">Alerta de Sangria de Caixa (Gaveta)</span><span className="text-[11px] text-ink-muted">Aviso pulsante de segurança quando o dinheiro em espécie atingir o limite.</span></div>
                  <button type="button" onClick={() => setFormData({ ...formData, cashDrawerLimitActive: !formData.cashDrawerLimitActive })} className={`w-11 h-6 rounded-full flex items-center p-0.5 transition-colors cursor-pointer shrink-0 border-2 ${formData.cashDrawerLimitActive ? 'bg-warning border-warning' : 'bg-transparent border-ink'}`}>
                    <div className={`w-4 h-4 rounded-full transition-transform shadow-sm ${formData.cashDrawerLimitActive ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink'}`} />
                  </button>
                </div>
                {formData.cashDrawerLimitActive && (
                  <div className="flex items-center gap-3 pt-2">
                    <span className="text-[11px] font-bold text-warning uppercase pointer-events-none">Avisar em (R$):</span>
                    <input type="text" value={formData.cashDrawerLimitValue} onChange={(e) => setFormData({ ...formData, cashDrawerLimitValue: e.target.value.replace(/[^0-9.,]/g, '') })} placeholder="0,00" className="pos-input w-40 h-9 text-xs font-bold tabular-nums border-warning/50 focus:border-warning" />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5 p-5 bg-solid-card border border-solid-border shadow-sm rounded-2xl mt-2">
                <label className="text-[14px] font-bold text-ink pointer-events-none">Chave PIX Oficial (Fechamento)</label>
                <p className="text-[11px] text-ink-muted mb-2 pointer-events-none">Usada para gerar QR Code Dinâmico na tela do cliente.</p>
                <input type="text" value={formData.pixKey} onChange={(e) => setFormData({ ...formData, pixKey: e.target.value })} className="pos-input font-bold text-accent" />
              </div>

              <ToggleSwitch label="Cobrar Taxa de Serviço (10%)" desc="Adiciona gorjeta sugerida por padrão no fechamento da conta." checked={formData.serviceTaxActive} onChange={(v) => setFormData({ ...formData, serviceTaxActive: v })} />
              <ToggleSwitch label="Repassar Taxa de Cartão" desc="Aumenta o total da conta se o método de pagamento for Crédito." checked={formData.cardFeePassThrough} onChange={(v) => setFormData({ ...formData, cardFeePassThrough: v })} />
            </div>
          )}

          {activeTab === 'operation' && (
            <div className="flex flex-col gap-4 relative z-10">
              <ToggleSwitch label="Modo NFC (Catraca/Pulseiras)" desc="Desativar obrigará a digitação manual dos cartões no PDV." checked={formData.nfcEnabled} onChange={(v) => setFormData({ ...formData, nfcEnabled: v })} />

              <div className="flex flex-col gap-3 p-5 bg-solid-card border border-solid-border shadow-sm rounded-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col pointer-events-none flex-1 pr-6"><span className="text-[14px] font-bold text-ink">Retornos Permitidos</span><span className="text-[11px] text-ink-muted">Permite emissão de retorno. Desativar encerra a conta no primeiro checkout.</span></div>
                  <button type="button" onClick={() => setFormData({ ...formData, returnsEnabled: !formData.returnsEnabled })} className={`w-11 h-6 rounded-full flex items-center p-0.5 transition-colors cursor-pointer shrink-0 border-2 ${formData.returnsEnabled ? 'bg-success border-success' : 'bg-transparent border-ink'}`}>
                    <div className={`w-4 h-4 rounded-full transition-transform shadow-sm ${formData.returnsEnabled ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink'}`} />
                  </button>
                </div>
                {formData.returnsEnabled && (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <span className="text-[11px] font-bold text-ink-muted uppercase pointer-events-none">Tempo Máximo:</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formData.returnTimeLimit}
                      onChange={(e) => setFormData({ ...formData, returnTimeLimit: e.target.value.replace(/\D/g, '') })}
                      placeholder="1440"
                      className="pos-input w-28 h-9 text-xs font-bold tabular-nums"
                    />
                    <span className="text-[11px] text-ink-muted font-bold pointer-events-none">
                      Minutos {returnEquivalence && <strong className="text-accent ml-1">{returnEquivalence}</strong>}
                    </span>
                  </div>
                )}
              </div>

              <ToggleSwitch label="Autoatendimento (Kiosks)" desc="Mantém o app web liberado para clientes criarem comandos e pedirem sozinhos." checked={formData.selfServiceEnabled} onChange={(v) => setFormData({ ...formData, selfServiceEnabled: v })} />
              <div className="h-px bg-solid-border my-2" />
              <ToggleSwitch label="Impressão Automática de NF/Recibo" desc="A impressão sem confirmação depende do navegador e da impressora do terminal." checked={formData.autoPrintEnabled} onChange={(v) => setFormData({ ...formData, autoPrintEnabled: v })} />
              <ToggleSwitch label="Pulso para Abrir Gaveta" desc="Hardware: Dispara o comando RJ11 na impressora ao receber Dinheiro." checked={formData.cashDrawerPulse} onChange={(v) => setFormData({ ...formData, cashDrawerPulse: v })} />
            </div>
          )}

          {activeTab === 'security' && (
            <div className="flex flex-col gap-4 relative z-10">

              <div className="flex flex-col gap-3 p-5 bg-solid-card border border-solid-border shadow-sm rounded-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col pointer-events-none flex-1 pr-6"><span className="text-[14px] font-bold text-ink">Senha PIN p/ Cancelar Pedidos</span><span className="text-[11px] text-ink-muted">Apenas usuários com nível 'Gerente' poderão estornar no PDV.</span></div>
                  <button type="button" onClick={() => setFormData({ ...formData, managerPinForCancel: !formData.managerPinForCancel })} className={`w-11 h-6 rounded-full flex items-center p-0.5 transition-colors cursor-pointer shrink-0 border-2 ${formData.managerPinForCancel ? 'bg-danger border-danger' : 'bg-transparent border-ink'}`}>
                    <div className={`w-4 h-4 rounded-full transition-transform shadow-sm ${formData.managerPinForCancel ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink'}`} />
                  </button>
                </div>
                {formData.managerPinForCancel && (
                  <div className="flex items-center gap-3 pt-2">
                    <span className="text-[11px] font-bold text-ink-muted uppercase pointer-events-none">Tolerância p/ Atendente:</span>
                    <input type="text" inputMode="numeric" value={formData.cancelToleranceTime} onChange={(e) => setFormData({ ...formData, cancelToleranceTime: e.target.value.replace(/\D/g, '') })} className="pos-input w-28 h-9 text-xs font-bold tabular-nums" />
                    <span className="text-[11px] text-ink-muted font-medium pointer-events-none">minutos (Após isso, só com senha)</span>
                  </div>
                )}
              </div>

              <ToggleSwitch label="Senha PIN p/ Sangria" danger={true} desc="Obriga autorização gerencial no momento de retirar dinheiro do caixa vivo." checked={formData.managerPinForBleed} onChange={(v) => setFormData({ ...formData, managerPinForBleed: v })} />

              <div className="flex flex-col gap-2 p-5 bg-solid-card border border-solid-border shadow-sm rounded-2xl mt-4">
                <label className="text-[14px] font-bold text-ink pointer-events-none">Alerta Global de Ruptura de Estoque</label>
                <p className="text-[11px] text-ink-muted mb-2 pointer-events-none">Exibe ícone vermelho no botão do produto no PDV quando ele atingir esta quantidade.</p>
                <div className="flex items-center gap-3">
                  <input type="text" inputMode="numeric" value={formData.stockRuptureAlert} onChange={(e) => setFormData({ ...formData, stockRuptureAlert: e.target.value.replace(/\D/g, '') })} className="pos-input w-36 text-sm font-bold tabular-nums border-danger/50 focus:border-danger" />
                  <span className="text-xs font-bold text-ink-muted pointer-events-none">Unidades</span>
                </div>
              </div>

            </div>
          )}

        </div>
      </div>
    </div>
  );
}