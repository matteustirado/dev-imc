import { useRef } from 'react';
import {
  Loader2,
  Ticket,
  CalendarClock,
  Gift,
  Plus,
  X,
  Sparkles,
  Users,
  Repeat,
  UserCheck,
  FileText
} from 'lucide-react';
import {
  TRIGGER_MODES,
  VOUCHER_TARGETS,
  VOUCHER_TYPES,
  BENEFIT_TYPES,
  CLIENT_CRITERIA_TYPES,
  BIRTHDAY_WINDOWS,
  TARGET_SCOPES,
  WEEK_DAYS,
  ALL_MENU_CATEGORIES,
  VOUCHER_PRESETS
} from './useVoucher';
import { VoucherCustomSelect, VoucherMenuAutocomplete } from './VoucherSelectControls';

export function VoucherForm({ formData, setFormData, onSave, isPending, errorMsg, menuItems }) {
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

  const rules = formData.rules || {};
  const criteriaType = rules.clientCriteriaType || 'NONE';
  const descriptionValue = formData.description ?? rules.description ?? '';

  const updateRule = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      rules: { ...(prev.rules || {}), [field]: value }
    }));
  };

  const handleDescriptionChange = (value) => {
    setFormData((prev) => ({
      ...prev,
      description: value,
      rules: { ...(prev.rules || {}), description: value }
    }));
  };

  const handleCriteriaTypeChange = (nextCriteria) => {
    setFormData((prev) => {
      const next = {
        ...prev,
        rules: {
          ...(prev.rules || {}),
          clientCriteriaType: nextCriteria
        }
      };
      if (nextCriteria !== 'NONE' && prev.appliesTo === 'CONSUMPTION') {
        next.appliesTo = 'ENTRY';
      }
      if (nextCriteria !== 'NONE' && !prev.code?.trim()) {
        next.triggerMode = 'AUTOMATIC';
      }
      return next;
    });
  };

  const handleToggleDay = (day) => {
    const current = formData.weekDays || [];
    const updated = current.includes(day) ? current.filter((d) => d !== day) : [...current, day];
    setFormData({ ...formData, weekDays: updated });
  };

  const handleToggleCategory = (category) => {
    const current = rules.targetCategories || [];
    const updated = current.includes(category)
      ? current.filter((c) => c !== category)
      : [...current, category];
    updateRule('targetCategories', updated);
  };

  const handleAddItem = () => {
    setFormData((prev) => ({
      ...prev,
      freeItems: [...(prev.freeItems || []), { id: `new-${Date.now()}`, productId: '', name: '', qty: 1 }]
    }));
  };

  const handleUpdateItem = (index, patch) => {
    const next = [...(formData.freeItems || [])];
    next[index] = { ...next[index], ...patch };
    setFormData({ ...formData, freeItems: next });
  };

  const handleRemoveItem = (index) => {
    const next = [...(formData.freeItems || [])];
    next.splice(index, 1);
    setFormData({ ...formData, freeItems: next });
  };

  const applyPreset = (preset) => {
    setFormData((prev) => ({
      ...prev,
      ...preset.patch,
      rules: { ...(prev.rules || {}), ...(preset.patch.rules || {}) }
    }));
  };

  const handleBenefitChange = (val) => {
    const next = { ...formData, benefitType: val };
    if (val === 'companion_entry') {
      next.appliesTo = 'ENTRY';
      next.triggerMode = 'CODE';
    } else if (val === 'buy_x_get_y') {
      next.appliesTo = 'CONSUMPTION';
      next.rules = { ...(formData.rules || {}), clientCriteriaType: 'NONE' };
    }
    setFormData(next);
  };

  const showProductPicker =
    formData.benefitType === 'free_item' ||
    (formData.benefitType === 'buy_x_get_y' && (rules.targetScope || 'PRODUCTS') === 'PRODUCTS');

  const canSubmit =
    Boolean(formData.name?.trim()) &&
    (formData.triggerMode === 'AUTOMATIC' || Boolean(formData.code?.trim()));

  return (
    <div className="flex flex-col h-full min-h-0 max-w-4xl mx-auto w-full">
      <form
        ref={formScrollRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerMove={handlePointerMove}
        className="flex-1 flex flex-col gap-6 overflow-y-auto no-scrollbar px-2 pb-40 cursor-grab active:cursor-grabbing"
      >
        {!formData.id && (
          <div className="surface-solid rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm mt-2 shrink-0 border border-accent/25 bg-accent-soft/15">
            <div className="flex items-center gap-2 text-xs font-bold text-ink">
              <Sparkles size={15} className="text-accent" />
              <span>Modelos Inteligentes Rápidos:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {VOUCHER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="h-8 px-3.5 rounded-xl bg-solid-card border border-solid-border-strong hover:border-accent hover:text-accent text-xs font-bold transition-colors cursor-pointer shadow-sm"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-4 shadow-sm shrink-0 relative z-40">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <Ticket size={16} className="text-accent" /> Identificação & Gatilho
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-50">
            <VoucherCustomSelect
              label="Modo de Ativação"
              value={formData.triggerMode}
              options={TRIGGER_MODES}
              onChange={(val) => setFormData({ ...formData, triggerMode: val, code: val === 'AUTOMATIC' ? '' : formData.code })}
            />
            <VoucherCustomSelect
              label="Onde o Benefício se Aplica"
              value={formData.appliesTo}
              options={VOUCHER_TARGETS}
              onChange={(val) => setFormData({ ...formData, appliesTo: val })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className={`flex flex-col gap-1.5 ${formData.triggerMode === 'AUTOMATIC' ? 'md:col-span-3' : 'md:col-span-2'}`}>
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Nome da Regra / Campanha</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Ex: Aniversariante VIP, Quinta Jovem ou Entrada em Dupla"
                className="pos-input font-semibold relative z-10"
              />
            </div>

            {formData.triggerMode === 'CODE' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">Código Resgatável</label>
                <input
                  type="text"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase().replace(/\s/g, '') })}
                  placeholder="Ex: DUPLA"
                  className="pos-input font-bold uppercase tracking-widest text-accent focus:border-accent relative z-10"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
              <FileText size={13} className="text-accent" /> Descrição / Regras do Voucher (Balão no Check-in)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={descriptionValue}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              placeholder="Ex: Entrada VIP mediante documento com foto. Não cumulativo com armário extra..."
              className="pos-input min-h-20! py-2.5! text-xs font-medium leading-relaxed resize-y relative z-10"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Limite Global de Usos (Opcional)</label>
              <input
                type="number"
                min="1"
                value={formData.usageLimit}
                onChange={(e) => setFormData({ ...formData, usageLimit: e.target.value })}
                placeholder="Ilimitado"
                className="pos-input font-semibold tabular-nums relative z-10"
              />
            </div>

            <button
              type="button"
              onClick={() => updateRule('stackable', !rules.stackable)}
              className={`h-11 px-4 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                rules.stackable
                  ? 'bg-success-soft/25 border-success/50 text-ink'
                  : 'bg-solid-card border-solid-border-strong text-ink-muted hover:border-accent/40 hover:text-ink'
              }`}
            >
              <span className="text-xs font-bold">Acumulável com outras promoções</span>
              <div
                className={`w-9 h-5 rounded-full flex items-center p-0.5 transition-colors border ${
                  rules.stackable
                    ? 'bg-success border-success'
                    : 'bg-solid-panel border-solid-border-strong'
                }`}
              >
                <div
                  className={`w-3.5 h-3.5 rounded-full transition-transform ${
                    rules.stackable ? 'translate-x-4 bg-white' : 'translate-x-0 bg-ink-muted'
                  }`}
                />
              </div>
            </button>
          </div>
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm shrink-0 relative z-30">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <UserCheck size={16} className="text-accent" /> Critério Automático do Site (Cliente Cadastrado)
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-50">
            <VoucherCustomSelect
              label="Regra de Elegibilidade por Cadastro"
              value={criteriaType}
              options={CLIENT_CRITERIA_TYPES}
              onChange={handleCriteriaTypeChange}
            />

            {criteriaType !== 'NONE' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-muted pointer-events-none">
                  Limite de Usos por Cliente (Opcional)
                </label>
                <input
                  type="number"
                  min="1"
                  value={rules.maxUsesPerClient ?? ''}
                  onChange={(e) => updateRule('maxUsesPerClient', e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Ex: 1 (vazio = ilimitado)"
                  className="pos-input h-11 font-semibold tabular-nums relative z-10"
                />
              </div>
            )}
          </div>

          {criteriaType === 'BIRTHDAY' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-2xl bg-accent-soft/15 border border-accent/30 relative z-40">
              <VoucherCustomSelect
                label="Janela do Aniversariante"
                value={rules.birthdayWindow || 'DAY'}
                options={BIRTHDAY_WINDOWS}
                onChange={(val) => updateRule('birthdayWindow', val)}
              />
              <div className="flex items-center">
                <p className="text-xs text-ink-muted leading-relaxed">
                  O sistema cruza a data de nascimento cadastrada no site ao buscar o{' '}
                  <strong className="text-ink">@username</strong> no Check-in e aplica automaticamente.
                </p>
              </div>
            </div>
          )}

          {criteriaType === 'AGE_RANGE' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-2xl bg-accent-soft/15 border border-accent/30 relative z-10">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted">Idade Mínima (Anos)</label>
                <input
                  type="number"
                  min="18"
                  max="120"
                  value={rules.minAge ?? ''}
                  onChange={(e) => updateRule('minAge', e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Ex: 18"
                  className="pos-input h-10 font-bold tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted">Idade Máxima (Anos)</label>
                <input
                  type="number"
                  min="18"
                  max="120"
                  value={rules.maxAge ?? ''}
                  onChange={(e) => updateRule('maxAge', e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Ex: 25 (vazio = sem limite)"
                  className="pos-input h-10 font-bold tabular-nums"
                />
              </div>
            </div>
          )}

          {criteriaType === 'SIGNUP_PERIOD' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-2xl bg-accent-soft/15 border border-accent/30 relative z-10">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted">Cadastrados a partir de</label>
                <input
                  type="date"
                  value={rules.signupStartDate || ''}
                  onChange={(e) => updateRule('signupStartDate', e.target.value)}
                  className="pos-input h-10 text-[13px] font-bold tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted">Cadastrados até</label>
                <input
                  type="date"
                  value={rules.signupEndDate || ''}
                  onChange={(e) => updateRule('signupEndDate', e.target.value)}
                  className="pos-input h-10 text-[13px] font-bold tabular-nums"
                />
              </div>
            </div>
          )}
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm shrink-0 relative z-20">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <CalendarClock size={16} className="text-warning" /> Regras de Validade & Horário
          </h3>

          <div className="w-full md:w-1/2 relative z-50">
            <VoucherCustomSelect
              label="Tipo de Validade"
              value={formData.type}
              options={VOUCHER_TYPES}
              onChange={(val) => setFormData({ ...formData, type: val })}
            />
          </div>

          {formData.type === 'individual' && (
            <div className="p-4 rounded-xl bg-solid-panel border border-solid-border-strong text-[13px] font-semibold text-ink-muted pointer-events-none">
              Este voucher será encerrado automaticamente após o primeiro resgate.
            </div>
          )}

          {(formData.type === 'pontual' || formData.type === 'periodo') && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-in fade-in zoom-in-95 duration-200 relative z-10">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Data Inicial</label>
                <input type="date" value={formData.dateStart} onChange={(e) => setFormData({ ...formData, dateStart: e.target.value })} className="pos-input h-10 text-[13px] font-bold tabular-nums" />
              </div>
              {formData.type === 'periodo' && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Data Final</label>
                  <input type="date" value={formData.dateEnd} onChange={(e) => setFormData({ ...formData, dateEnd: e.target.value })} className="pos-input h-10 text-[13px] font-bold tabular-nums" />
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Hora Início (Opc.)</label>
                <input type="time" value={formData.timeStart} onChange={(e) => setFormData({ ...formData, timeStart: e.target.value })} className="pos-input h-10 text-[13px] font-bold tabular-nums" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Hora Fim (Opc.)</label>
                <input type="time" value={formData.timeEnd} onChange={(e) => setFormData({ ...formData, timeEnd: e.target.value })} className="pos-input h-10 text-[13px] font-bold tabular-nums" />
              </div>
            </div>
          )}

          {formData.type === 'semanal' && (
            <div className="flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200 relative z-10">
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Dias da Semana Ativos</label>
                <div className="flex flex-wrap gap-2">
                  {WEEK_DAYS.map((day) => {
                    const isSelected = formData.weekDays?.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={Boolean(isSelected)}
                        onClick={() => handleToggleDay(day)}
                        className={`h-10 px-4 rounded-xl text-[12px] font-bold transition-all border cursor-pointer ${
                          isSelected
                            ? 'bg-accent text-white border-accent shadow-md'
                            : 'bg-solid-panel border-solid-border-strong text-ink-muted hover:border-accent/50 hover:text-ink'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex gap-4">
                <div className="flex flex-col gap-1.5 w-36">
                  <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Hora Início</label>
                  <input type="time" value={formData.timeStart} onChange={(e) => setFormData({ ...formData, timeStart: e.target.value })} className="pos-input h-10 text-[13px] font-bold tabular-nums" />
                </div>
                <div className="flex flex-col gap-1.5 w-36">
                  <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Hora Fim</label>
                  <input type="time" value={formData.timeEnd} onChange={(e) => setFormData({ ...formData, timeEnd: e.target.value })} className="pos-input h-10 text-[13px] font-bold tabular-nums" />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="surface-solid rounded-3xl flex flex-col shadow-sm border border-solid-border shrink-0 relative z-10">
          <div className="p-6 border-b border-solid-border bg-solid-panel pointer-events-none rounded-t-3xl">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              <Gift size={16} className="text-success" /> Mecânica do Benefício
            </h3>
            <p className="text-xs text-ink-muted mt-1">Configure exatamente o que o sistema executa ao aplicar este voucher.</p>
          </div>

          <div className="p-6 flex flex-col gap-5">
            <div className="w-full md:w-2/3 relative z-50">
              <VoucherCustomSelect
                label="Tipo de Benefício"
                value={formData.benefitType}
                options={BENEFIT_TYPES}
                onChange={handleBenefitChange}
              />
            </div>

            {formData.benefitType === 'percent' && (
              <div className="flex flex-col gap-1.5 w-full md:w-1/3 animate-in fade-in slide-in-from-top-2 relative z-40">
                <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">Desconto (%)</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={formData.benefitValue}
                  onChange={(e) => setFormData({ ...formData, benefitValue: e.target.value.replace(/[^0-9]/g, '') })}
                  placeholder="Ex: 50"
                  className="pos-input text-lg font-bold tabular-nums relative z-10"
                />
              </div>
            )}

            {(formData.benefitType === 'fixed' || formData.benefitType === 'fixed_price') && (
              <div className="flex flex-col gap-1.5 w-full md:w-1/3 animate-in fade-in slide-in-from-top-2 relative z-40">
                <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none">
                  {formData.benefitType === 'fixed_price' ? 'Valor Final Fixo (R$)' : 'Desconto Fixo (R$)'}
                </label>
                <input
                  type="text"
                  value={formData.benefitValue}
                  onChange={(e) => setFormData({ ...formData, benefitValue: e.target.value.replace(/[^0-9.,]/g, '') })}
                  placeholder="Ex: 25.00"
                  className="pos-input text-lg font-bold tabular-nums relative z-10"
                />
              </div>
            )}

            {formData.benefitType === 'companion_entry' && (
              <div className="flex flex-col gap-4 p-5 bg-accent-soft/20 border border-accent/30 rounded-2xl animate-in fade-in slide-in-from-top-2 relative z-40">
                <div className="flex items-center gap-2 text-xs font-bold text-accent">
                  <Users size={15} /> Regra de Entrada em Dupla (Cupom Pai → Voucher Filho Nomeado)
                </div>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Ao aplicar na entrada da 1ª pessoa, o caixa informa o nome do acompanhante e o sistema gera automaticamente um voucher filho único vinculado à comanda.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase text-ink-muted">Desconto da 1ª Pessoa (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={rules.primaryDiscountPercent ?? 0}
                      onChange={(e) => updateRule('primaryDiscountPercent', Number(e.target.value))}
                      className="pos-input h-10 font-bold tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase text-success">Desconto do Acompanhante (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={rules.companionDiscountPercent ?? 100}
                      onChange={(e) => updateRule('companionDiscountPercent', Number(e.target.value))}
                      className="pos-input h-10 font-bold tabular-nums border-success/40"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase text-ink-muted">Validade do Voucher Filho (min)</label>
                    <input
                      type="number"
                      min="5"
                      value={rules.childValidityMinutes ?? 30}
                      onChange={(e) => updateRule('childValidityMinutes', Number(e.target.value))}
                      className="pos-input h-10 font-bold tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {formData.benefitType === 'buy_x_get_y' && (
              <div className="flex flex-col gap-4 p-5 bg-warning-soft/25 border border-warning/30 rounded-2xl animate-in fade-in slide-in-from-top-2 relative z-40">
                <div className="flex items-center gap-2 text-xs font-bold text-warning">
                  <Repeat size={15} /> Regra de Rodada Dupla / Compre X Leve Y
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase text-ink-muted">Cliente Compra (Qtd)</label>
                    <input
                      type="number"
                      min="1"
                      value={rules.buyQty ?? 1}
                      onChange={(e) => updateRule('buyQty', Math.max(1, Number(e.target.value)))}
                      className="pos-input h-11 font-bold tabular-nums text-center"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase text-success">Ganha Extra Grátis (Qtd)</label>
                    <input
                      type="number"
                      min="1"
                      value={rules.getQty ?? 1}
                      onChange={(e) => updateRule('getQty', Math.max(1, Number(e.target.value)))}
                      className="pos-input h-11 font-bold tabular-nums text-center border-success/40"
                    />
                  </div>
                  <div className="relative z-50">
                    <VoucherCustomSelect
                      label="Escopo no Cardápio"
                      value={rules.targetScope || 'PRODUCTS'}
                      options={TARGET_SCOPES}
                      onChange={(val) => updateRule('targetScope', val)}
                    />
                  </div>
                </div>

                {(rules.targetScope || 'PRODUCTS') === 'CATEGORIES' && (
                  <div className="flex flex-col gap-2 pt-2">
                    <label className="text-[10px] font-bold uppercase text-ink-muted">Categorias Participantes</label>
                    <div className="flex flex-wrap gap-2">
                      {ALL_MENU_CATEGORIES.map((cat) => {
                        const selected = (rules.targetCategories || []).includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => handleToggleCategory(cat)}
                            className={`h-9 px-3.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              selected
                                ? 'bg-accent text-white border-accent shadow-md'
                                : 'bg-solid-panel border-solid-border-strong text-ink-muted hover:text-ink hover:border-accent/50'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {showProductPicker && (
              <div className="flex flex-col gap-3 p-4 bg-solid/50 rounded-2xl border border-solid-border animate-in fade-in slide-in-from-top-2 relative z-30">
                <label className="text-[11px] font-bold uppercase text-ink-muted">
                  {formData.benefitType === 'buy_x_get_y' ? 'Bebidas / Produtos Elegíveis na Rodada Dupla' : 'Itens Grátis Inclusos no Voucher'}
                </label>

                {formData.freeItems?.length === 0 ? (
                  <div className="py-6 text-center text-ink-muted text-sm border-2 border-dashed border-solid-border-strong rounded-xl pointer-events-none">
                    Nenhum produto selecionado ainda.
                  </div>
                ) : (
                  formData.freeItems?.map((item, index) => (
                    <div key={item.id} style={{ zIndex: 100 - index }} className="flex flex-col md:flex-row gap-3 items-end p-3 bg-solid-card border border-solid-border rounded-xl shadow-sm relative">
                      <div className="flex-1 w-full">
                        <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none mb-1 block">Item do Cardápio</label>
                        <VoucherMenuAutocomplete
                          value={item.name}
                          onChange={(val) => handleUpdateItem(index, { name: val, productId: '' })}
                          onSelect={(opt) => handleUpdateItem(index, { id: opt.id, productId: opt.id, name: opt.name })}
                          menuItems={menuItems}
                        />
                      </div>
                      {formData.benefitType === 'free_item' && (
                        <div className="w-full md:w-24">
                          <label className="text-[10px] font-bold uppercase text-ink-muted pointer-events-none mb-1 block">Qtd</label>
                          <input
                            type="number"
                            min="1"
                            value={item.qty}
                            onChange={(e) => handleUpdateItem(index, { qty: Math.max(1, Number(e.target.value)) })}
                            className="pos-input h-11 text-center font-bold relative z-10"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(index)}
                        className="w-11 h-11 rounded-xl bg-danger-soft text-danger flex items-center justify-center hover:bg-danger hover:text-white transition-colors cursor-pointer shrink-0 relative z-10"
                      >
                        <X size={16} strokeWidth={3} />
                      </button>
                    </div>
                  ))
                )}

                <button
                  type="button"
                  onClick={handleAddItem}
                  disabled={menuItems.length === 0}
                  className="h-11 w-full border-2 border-dashed border-solid-border-strong rounded-xl flex items-center justify-center gap-2 text-[12px] font-bold text-ink-muted hover:text-ink hover:border-solid-border hover:bg-solid-panel transition-all cursor-pointer bg-solid-card relative z-0 disabled:opacity-50"
                >
                  <Plus size={16} strokeWidth={2.5} />
                  {menuItems.length === 0 ? 'Cadastre produtos no Cardápio primeiro' : 'Adicionar Produto'}
                </button>
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-xs font-bold">
            {errorMsg}
          </div>
        )}
      </form>

      <div className="shrink-0 pt-4 pb-2 border-t border-solid-border flex gap-3 z-10 px-2 mt-2">
        <button
          type="button"
          onClick={onSave}
          disabled={isPending || !canSubmit}
          className="btn-primary flex-1 shadow-lg h-12! text-[15px] disabled:opacity-50"
        >
          {isPending ? <Loader2 size={18} className="animate-spin" /> : formData.id ? 'Salvar Alterações' : 'Criar e Ativar Voucher'}
        </button>
      </div>
    </div>
  );
}
