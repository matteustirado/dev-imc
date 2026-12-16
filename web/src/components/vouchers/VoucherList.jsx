import { useState, useMemo } from 'react';
import {
  Loader2,
  Edit2,
  Trash2,
  Pause,
  Play,
  Ticket,
  Sparkles,
  Users,
  Repeat,
  Clock,
  Search,
  UserCheck
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';

function getBenefitSummary(voucher) {
  const rules = voucher.rules || {};
  switch (voucher.benefitType) {
    case 'vip':
      return 'Isenção Total (VIP)';
    case 'percent':
      return `${voucher.benefitValue || 0}% OFF`;
    case 'fixed':
      return `R$ ${Number(voucher.benefitValue || 0).toFixed(2).replace('.', ',')} OFF`;
    case 'fixed_price':
      return `Preço Fixo R$ ${Number(voucher.benefitValue || 0).toFixed(2).replace('.', ',')}`;
    case 'free_item':
      return `${voucher.freeItems?.length || 0} item(ns) grátis`;
    case 'companion_entry':
      return `Dupla (2º ${rules.companionDiscountPercent ?? 100}% OFF)`;
    case 'buy_x_get_y': {
      const b = rules.buyQty || 1;
      const g = rules.getQty || 1;
      return b === 1 && g === 1 ? 'Rodada Dupla (1+1)' : `Compre ${b} Leve ${b + g}`;
    }
    default:
      return voucher.benefitType;
  }
}

function getValiditySummary(voucher) {
  if (voucher.type === 'indefinido') return 'Sempre ativo';
  if (voucher.type === 'individual') return 'Uso único';
  if (voucher.type === 'semanal') {
    const days = voucher.weekDays?.length ? voucher.weekDays.join(', ') : 'Todos os dias';
    const time = voucher.timeStart && voucher.timeEnd ? ` · ${voucher.timeStart}–${voucher.timeEnd}` : '';
    return `${days}${time}`;
  }
  if (voucher.type === 'pontual') {
    return voucher.dateStart ? `Data ${voucher.dateStart}` : 'Data específica';
  }
  if (voucher.type === 'periodo') {
    return `${voucher.dateStart || '?'} até ${voucher.dateEnd || '?'}`;
  }
  return 'Personalizado';
}

function getClientCriteriaBadge(voucher) {
  const rules = voucher.rules || {};
  const type = rules.clientCriteriaType;
  if (!type || type === 'NONE') return null;

  if (type === 'BIRTHDAY') {
    const winMap = { DAY: 'Dia', WEEK: 'Semana', MONTH: 'Mês' };
    return `Aniversariante (${winMap[rules.birthdayWindow] || 'Dia'})`;
  }
  if (type === 'AGE_RANGE') {
    const min = rules.minAge;
    const max = rules.maxAge;
    if (min && max) return `Idade ${min}–${max}`;
    if (min) return `Idade ${min}+`;
    if (max) return `Até ${max} anos`;
    return 'Faixa Etária';
  }
  if (type === 'SIGNUP_PERIOD') {
    return 'Período de Cadastro';
  }
  return null;
}

export function VoucherList({
  vouchers = [],
  pendingChildren = [],
  isLoading,
  onEdit,
  onToggleStatus,
  onDelete,
  isTogglePending,
  isDeletePending
}) {
  const [filterTab, setFilterTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [itemToDelete, setItemToDelete] = useState(null);

  const tabsDrag = useDragToScroll('x');
  const listDrag = useDragToScroll('y');
  const childrenDrag = useDragToScroll('y');

  const filteredVouchers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (filterTab === 'CODE' && v.triggerMode !== 'CODE') return false;
      if (filterTab === 'AUTOMATIC' && v.triggerMode !== 'AUTOMATIC') return false;
      if (q) {
        const matchName = v.name?.toLowerCase().includes(q);
        const matchCode = v.code?.toLowerCase().includes(q);
        const matchDesc = v.description?.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchDesc) return false;
      }
      return true;
    });
  }, [vouchers, filterTab, search]);

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      <div className="bg-solid-panel rounded-3xl p-3 flex flex-wrap items-center justify-between gap-4 mb-5 shrink-0 shadow-sm border border-solid-border-strong">
        <div
          {...tabsDrag.dragProps}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar cursor-grab active:cursor-grabbing select-none"
        >
          {[
            { id: 'ALL', label: `Todos (${vouchers.length})` },
            { id: 'CODE', label: 'Códigos' },
            { id: 'AUTOMATIC', label: 'Automáticos' },
            { id: 'CHILDREN', label: `Acompanhantes (${pendingChildren.length})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`px-4 h-10 rounded-xl text-[13px] font-semibold transition-all border cursor-pointer whitespace-nowrap ${
                filterTab === tab.id
                  ? 'bg-accent text-white border-accent shadow-md'
                  : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink hover:border-accent/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filterTab !== 'CHILDREN' && (
          <div className="relative w-64 shrink-0">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-40 text-ink" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome ou código..."
              className="pos-input w-full h-10! rounded-xl! pl-9! pr-4! text-[13px] bg-solid-card!"
            />
          </div>
        )}
      </div>

      {filterTab === 'CHILDREN' ? (
        <div
          {...childrenDrag.dragProps}
          className="flex-1 overflow-y-auto no-scrollbar pb-10 cursor-grab active:cursor-grabbing select-none"
        >
          {isLoading ? (
            <div className="py-12 flex items-center justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
          ) : pendingChildren.length === 0 ? (
            <div className="py-14 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhum voucher de acompanhante pendente no momento.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {pendingChildren.map((child) => (
                <div key={child.id} className="list-card grid grid-cols-[1.5fr_1.5fr_1fr_1fr] gap-4 items-center px-5 py-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                      <Users size={18} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <strong className="text-sm font-bold text-ink truncate">{child.reservedForName || 'Acompanhante'}</strong>
                      <span className="text-[11px] text-ink-muted truncate">Origem: {child.parentName || child.parentCode}</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-xs font-black tracking-widest uppercase px-3 py-1.5 rounded-lg bg-accent-soft text-accent border border-accent/20">
                      {child.code}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-ink-muted flex items-center gap-1.5">
                    <Clock size={13} />
                    {child.validUntil
                      ? `Até ${new Date(child.validUntil).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                      : 'Sem expiração'}
                  </div>
                  <div className="flex justify-end">
                    <span className="text-[11px] font-bold uppercase px-3 py-1 rounded-full bg-warning-soft text-warning border border-warning/30">
                      Aguardando Entrada
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="grid grid-cols-[2fr_1.3fr_1.4fr_0.9fr_1.1fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10 shrink-0">
            <span>Voucher / Campanha</span>
            <span>Gatilho & Critério</span>
            <span>Benefício & Validade</span>
            <span className="text-center">Usos</span>
            <span className="text-right pr-2">Ações</span>
          </div>

          <div
            {...listDrag.dragProps}
            className="flex-1 overflow-y-auto no-scrollbar pb-10 cursor-grab active:cursor-grabbing select-none"
          >
            <div className="flex flex-col gap-2">
              {isLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3">
                  <Loader2 size={24} className="animate-spin text-accent" />
                  <span className="text-xs font-semibold opacity-60">Carregando vouchers...</span>
                </div>
              ) : filteredVouchers.length === 0 ? (
                <div className="py-14 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
                  Nenhum voucher cadastrado nesta visualização.
                </div>
              ) : (
                filteredVouchers.map((voucher) => {
                  const isActive = voucher.status === 'active';
                  const isAuto = voucher.triggerMode === 'AUTOMATIC';
                  const criteriaBadge = getClientCriteriaBadge(voucher);

                  return (
                    <div
                      key={voucher.id}
                      className={`list-card grid grid-cols-[2fr_1.3fr_1.4fr_0.9fr_1.1fr] gap-4 items-center px-5 py-3.5 group transition-all ${!isActive ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${isAuto ? 'bg-warning-soft text-warning border-warning/30' : 'bg-accent-soft text-accent border-accent/20'}`}>
                          {criteriaBadge ? (
                            <UserCheck size={17} />
                          ) : voucher.benefitType === 'buy_x_get_y' ? (
                            <Repeat size={17} />
                          ) : voucher.benefitType === 'companion_entry' ? (
                            <Users size={17} />
                          ) : isAuto ? (
                            <Sparkles size={17} />
                          ) : (
                            <Ticket size={17} />
                          )}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <strong className="text-sm font-bold text-ink truncate">{voucher.name}</strong>
                          <span className="text-[11px] font-semibold text-ink-muted truncate">
                            {voucher.description || voucher.appliesTo}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-start gap-1 min-w-0">
                        {isAuto ? (
                          <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-lg bg-warning-soft text-warning border border-warning/30">
                            Automático
                          </span>
                        ) : (
                          <span className="text-xs font-black tracking-widest uppercase px-2.5 py-0.5 rounded-lg bg-solid-panel text-accent border border-solid-border-strong">
                            {voucher.code}
                          </span>
                        )}
                        {criteriaBadge && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-accent-soft text-accent border border-accent/25 truncate max-w-full">
                            {criteriaBadge}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-ink truncate">{getBenefitSummary(voucher)}</span>
                        <span className="text-[11px] text-ink-muted truncate mt-0.5">{getValiditySummary(voucher)}</span>
                      </div>

                      <div className="flex flex-col items-center">
                        <span className="text-xs font-bold tabular-nums text-ink">
                          {voucher.usageCount}{voucher.usageLimit ? ` / ${voucher.usageLimit}` : ''}
                        </span>
                        <span className={`text-[10px] font-bold uppercase mt-0.5 ${isActive ? 'text-success' : 'text-warning'}`}>
                          {isActive ? 'Ativo' : 'Pausado'}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => onEdit(voucher)}
                          className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-accent hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm"
                          title="Editar Voucher"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={isTogglePending}
                          onClick={() => onToggleStatus(voucher.id)}
                          className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-warning hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm disabled:opacity-40"
                          title={isActive ? 'Pausar Voucher' : 'Reativar Voucher'}
                        >
                          {isActive ? <Pause size={14} /> : <Play size={14} />}
                        </button>
                        <button
                          type="button"
                          disabled={isDeletePending}
                          onClick={() => setItemToDelete(voucher)}
                          className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-danger hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm disabled:opacity-40"
                          title="Excluir Voucher"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {itemToDelete && (
        <div
          className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setItemToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200"
          >
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto mb-1">
                <Trash2 size={24} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Excluir Voucher?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Remover <strong>{itemToDelete.name}</strong>? Se já possuir histórico de resgates, ele será apenas desativado para manter a auditoria.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink font-bold text-[13px] cursor-pointer shadow-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(itemToDelete.id);
                  setItemToDelete(null);
                }}
                className="flex-1 h-11 rounded-xl bg-danger text-white font-bold text-[13px] cursor-pointer shadow-md"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
