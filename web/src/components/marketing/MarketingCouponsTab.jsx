import { useState, useMemo, useEffect } from 'react';
import {
  Ticket,
  Save,
  Loader2,
  Check,
  Globe,
  EyeOff,
  Plus,
  X,
  Search,
  ArrowLeft, Calendar
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { MarketingModalHeaderActions } from './MarketingSectionModal';
import { LocalizedInput } from './LocalizedInput';
import { GlassDatePicker } from '../common/GlassDatePicker';

const WEEKDAY_BUTTONS = [
  { day: 0, label: 'Dom' },
  { day: 1, label: 'Seg' },
  { day: 2, label: 'Ter' },
  { day: 3, label: 'Qua' },
  { day: 4, label: 'Qui' },
  { day: 5, label: 'Sex' },
  { day: 6, label: 'Sáb' }
];

export function MarketingCouponsTab({ couponsData }) {
  const { coupons, isLoading, updateCouponMutation } = couponsData;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [draft, setDraft] = useState(null);
  const [newSpecificDate, setNewSpecificDate] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const listDrag = useDragToScroll('y');
  const detailDrag = useDragToScroll('y');

  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.code}`.toLowerCase().includes(q);
    });
  }, [coupons, searchQuery]);

  const activeCoupon = useMemo(() => {
    if (!filteredCoupons.length) return null;
    if (selectedId) {
      const found = filteredCoupons.find((c) => c.id === selectedId);
      if (found) return found;
    }
    return filteredCoupons[0];
  }, [filteredCoupons, selectedId]);

  useEffect(() => {
    if (!activeCoupon) {
      setDraft(null);
      return;
    }
    setDraft({
      publishOnSite: Boolean(activeCoupon.publishOnSite),
      siteDailyLimit:
        activeCoupon.siteDailyLimit === null || activeCoupon.siteDailyLimit === undefined
          ? ''
          : String(activeCoupon.siteDailyLimit),
      siteMeta: JSON.parse(JSON.stringify(activeCoupon.siteMeta || {}))
    });
  }, [activeCoupon]);

  const handleSelectCoupon = (coupon) => {
    setSelectedId(coupon.id);
    setFeedback('');
    setError('');
  };

  const toggleWeekday = (dayNum) => {
    if (!draft) return;
    const current = Array.isArray(draft.siteMeta.weekdays) ? draft.siteMeta.weekdays : [];
    const next = current.includes(dayNum)
      ? current.filter((d) => d !== dayNum)
      : [...current, dayNum].sort((a, b) => a - b);
    setDraft((prev) => ({
      ...prev,
      siteMeta: { ...prev.siteMeta, weekdays: next }
    }));
  };

  const addSpecificDate = () => {
    if (!newSpecificDate || !/^\d{4}-\d{2}-\d{2}$/.test(newSpecificDate) || !draft) return;
    const current = Array.isArray(draft.siteMeta.specificDates) ? draft.siteMeta.specificDates : [];
    if (!current.includes(newSpecificDate)) {
      setDraft((prev) => ({
        ...prev,
        siteMeta: {
          ...prev.siteMeta,
          specificDates: [...current, newSpecificDate].sort()
        }
      }));
    }
    setNewSpecificDate('');
  };

  const removeSpecificDate = (dateStr) => {
    if (!draft) return;
    setDraft((prev) => ({
      ...prev,
      siteMeta: {
        ...prev.siteMeta,
        specificDates: (prev.siteMeta.specificDates || []).filter((d) => d !== dateStr)
      }
    }));
  };

  const handleSave = () => {
    if (!activeCoupon || !draft) return;
    setError('');
    setFeedback('');

    updateCouponMutation.mutate(
      {
        id: activeCoupon.id,
        payload: {
          publishOnSite: draft.publishOnSite,
          siteDailyLimit: draft.siteDailyLimit === '' ? null : parseInt(draft.siteDailyLimit, 10),
          siteMeta: draft.siteMeta
        }
      },
      {
        onSuccess: () => {
          setFeedback('Configuração do cupom atualizada no site.');
          setTimeout(() => setFeedback(''), 3500);
        },
        onError: (err) => {
          setError(err.response?.data?.error || 'Erro ao salvar configuração do cupom.');
        }
      }
    );
  };

  return (
    <div className="marketing-tab marketing-coupons flex-1 flex flex-col min-h-0 gap-5" data-reading={Boolean(selectedId && activeCoupon?.id === selectedId)}>
      {activeCoupon && draft && (
        <MarketingModalHeaderActions>
          <button type="button" className="marketing-coupon-back btn-secondary" onClick={() => { setSelectedId(null); setError(''); setFeedback(''); }} aria-label="Voltar aos cupons" title="Voltar aos cupons"><ArrowLeft size={18} /></button>
          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, publishOnSite: !prev.publishOnSite }))}
            className={`h-10 px-4 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
              draft.publishOnSite
                ? 'bg-success-soft border-success/40 text-success'
                : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
            }`}
          >
            {draft.publishOnSite ? <Globe size={14} /> : <EyeOff size={14} />}
            <span>{draft.publishOnSite ? 'Publicado no Site' : 'Oculto do Site'}</span>
          </button>

          <button
            type="button"
            disabled={updateCouponMutation.isPending}
            onClick={handleSave}
            className="marketing-floating-save btn-primary h-10! px-4! rounded-xl! shadow-md text-[13px]! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {updateCouponMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>Salvar Cupom</span>
          </button>
        </MarketingModalHeaderActions>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 marketing-toolbar bg-solid-panel border border-solid-border-strong rounded-3xl p-3.5 shrink-0 shadow-sm">
        <div className="text-xs font-semibold text-ink-muted px-1 leading-relaxed">
          Puxado automaticamente dos <strong className="text-ink">Vouchers do Vórtice</strong>. Ative no topo quais campanhas ficam disponíveis para resgate nominal no site.
        </div>

        <div className="relative w-full sm:w-68 shrink-0">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45 text-ink" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar voucher..."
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
          <span className="text-xs font-semibold opacity-60">Carregando campanhas de cupons...</span>
        </div>
      ) : filteredCoupons.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center border border-dashed border-solid-border-strong rounded-3xl p-8">
          <Ticket size={28} className="opacity-40" />
          <div>
            <p className="text-sm font-bold text-ink">Nenhum voucher cadastrado</p>
            <p className="text-xs text-ink-muted mt-1">
              Cadastre primeiro o voucher na seção Vouchers do painel administrativo para publicá-lo no site.
            </p>
          </div>
        </div>
      ) : (
        <div className="marketing-coupon-split marketing-split flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 overflow-hidden">
          <div
            {...listDrag.dragProps}
            className="marketing-coupon-list flex flex-col gap-3 overflow-y-auto no-scrollbar pr-1 pb-12 min-h-0 cursor-grab active:cursor-grabbing"
          >
            {filteredCoupons.map((coupon) => {
              const isSelected = activeCoupon?.id === coupon.id && (!compact || selectedId === coupon.id);
              return (
                <div
                  key={coupon.id}
                  onClick={() => handleSelectCoupon(coupon)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); handleSelectCoupon(coupon); } }}
                  className={`list-card p-4 flex flex-col gap-2.5 cursor-pointer transition-all border ${
                    isSelected
                      ? 'border-(--color-ink)! bg-(--color-solid-panel)! shadow-md ring-1 ring-(--color-ink)/20'
                      : 'border-solid-border hover:border-solid-border-strong'
                  } ${!coupon.isActive ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <strong className="text-sm font-bold text-ink block truncate">
                        {coupon.name || coupon.code}
                      </strong>
                      <span className="text-[11px] font-mono text-ink-muted mt-0.5 block truncate" title={coupon.code || undefined}>
                        {coupon.code || 'Automático'} · {coupon.benefitType}
                      </span>
                      {coupon.createdByName && (
                        <span className="block text-[11px] text-ink-muted truncate" title={coupon.createdByName}>Criado por {coupon.createdByName}</span>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[9.5px] font-bold uppercase border shrink-0 flex items-center gap-1 ${
                        coupon.publishOnSite && coupon.isActive
                          ? 'bg-success-soft text-success border-success/30'
                          : 'bg-solid-panel text-ink-muted border-solid-border'
                      }`}
                    >
                      {coupon.publishOnSite && coupon.isActive ? <Globe size={10} /> : <EyeOff size={10} />}
                      {coupon.publishOnSite ? 'No Site' : 'Interno'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted tabular-nums pt-2 border-t border-solid-border">
                    <span>Emitidos: <b className="text-ink">{coupon.stats?.totalClaims || 0}</b></span>
                    <span>Usados: <b className="text-success">{coupon.stats?.usedClaims || 0}</b></span>
                    <span>{coupon.isActive ? 'Ativo' : 'Pausado'}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {activeCoupon && draft && (
            <div
              {...detailDrag.dragProps}
              className="marketing-coupon-detail marketing-content-card surface-solid rounded-3xl border border-solid-border-strong p-6 flex flex-col gap-5 min-h-0 overflow-y-auto no-scrollbar pb-12 shadow-lg cursor-grab active:cursor-grabbing"
            >
              <div className="border-b border-solid-border pb-4">
                <span className="text-[11px] font-mono font-bold uppercase text-accent">
                  {activeCoupon.code || 'AUTO'} · {activeCoupon.appliesTo}
                </span>
                <h3 className="text-lg font-semibold text-ink truncate mt-0.5">{activeCoupon.name}</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[minmax(170px,0.75fr)_1.25fr] gap-4">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-ink">
                    Cota Diária de Emissões no Site (Opcional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={draft.siteDailyLimit}
                    onChange={(e) => setDraft((prev) => ({ ...prev, siteDailyLimit: e.target.value }))}
                    placeholder="Sem limite diário"
                    className="pos-input h-10! px-3.5! rounded-xl! text-[13px]! font-bold tabular-nums"
                  />
                </div>

                <div className="flex flex-col gap-2 min-w-0">
                  <label className="text-xs font-bold text-ink">Dias da Semana Liberados</label>
                  <div className="grid grid-cols-7 gap-1">
                    {WEEKDAY_BUTTONS.map((w) => {
                      const active = (draft.siteMeta.weekdays || []).includes(w.day);
                      return (
                        <button
                          key={w.day}
                          type="button"
                          onClick={() => toggleWeekday(w.day)}
                          className={`h-10 px-1 rounded-xl border text-[11px] font-bold flex items-center justify-center min-w-0 cursor-pointer transition-all ${
                            active
                              ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                              : 'bg-(--color-solid-panel)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)!'
                          }`}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 p-4 rounded-2xl bg-solid-panel border border-solid-border">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-ink-muted flex items-center gap-1.5">
                    <Calendar size={14} className="text-accent" /> Datas Específicas (se vazio usa os dias da semana)
                  </span>
                  <div className="marketing-coupon-date-controls">
                    <GlassDatePicker label="Data" value={newSpecificDate} onChange={setNewSpecificDate} />
                    <button
                      type="button"
                      disabled={!newSpecificDate} onClick={addSpecificDate}
                      className="btn-primary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={13} /> Adicionar
                    </button>
                  </div>
                </div>
                {(draft.siteMeta.specificDates || []).length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {draft.siteMeta.specificDates.map((d) => (
                      <span
                        key={d}
                        className="px-3 py-1.5 rounded-xl bg-solid-card border border-solid-border text-xs font-bold tabular-nums flex items-center gap-2"
                      >
                        {d.split('-').reverse().join('/')}
                        <button
                          type="button"
                          onClick={() => removeSpecificDate(d)}
                          className="text-danger cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <LocalizedInput
                  label="Etiqueta (Badge)"
                  value={draft.siteMeta.badge}
                  onChange={(val) => setDraft((prev) => ({ ...prev, siteMeta: { ...prev.siteMeta, badge: val } }))}
                  placeholder="Ex: Entrada"
                />
                <LocalizedInput
                  label="Título Curto do Card"
                  value={draft.siteMeta.shortTitle}
                  onChange={(val) => setDraft((prev) => ({ ...prev, siteMeta: { ...prev.siteMeta, shortTitle: val } }))}
                  placeholder="Ex: 30% OFF"
                />
                <LocalizedInput
                  label="Subtítulo Curto"
                  value={draft.siteMeta.miniSubtitle}
                  onChange={(val) => setDraft((prev) => ({ ...prev, siteMeta: { ...prev.siteMeta, miniSubtitle: val } }))}
                  placeholder="Ex: Válido até as 22h"
                />
                <LocalizedInput
                  label="Descrição do Benefício"
                  value={draft.siteMeta.discountLabel}
                  onChange={(val) => setDraft((prev) => ({ ...prev, siteMeta: { ...prev.siteMeta, discountLabel: val } }))}
                  placeholder="Ex: 30% OFF na entrada"
                />
              </div>

              <LocalizedInput
                label="Título Completo do Convite"
                value={draft.siteMeta.title}
                onChange={(val) => setDraft((prev) => ({ ...prev, siteMeta: { ...prev.siteMeta, title: val } }))}
                placeholder="Ex: Convite 30% OFF na Entrada"
              />

              <LocalizedInput
                label="Regras & Condições de Uso"
                multiline
                rows={3}
                value={draft.siteMeta.rules}
                onChange={(val) => setDraft((prev) => ({ ...prev, siteMeta: { ...prev.siteMeta, rules: val } }))}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
