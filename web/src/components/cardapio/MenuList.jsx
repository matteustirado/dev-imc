import { useState } from 'react';
import { AlertCircle, Coffee, Edit2, Loader2, Pause, Play, Search, Trash2 } from 'lucide-react';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { MenuFilters } from './MenuFilters';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const normalize = (value = '') => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function MenuList({ items = [], allItems = [], isLoading, isError, onRetry, error,
  activeGroup, setActiveGroup, activeCategory, setActiveCategory, categories, onEdit,
  onToggleAvailability, isTogglePending, onDelete, isDeletePending }) {
  const [search, setSearch] = useState('');
  const [itemToDelete, setItemToDelete] = useState(null);
  const grab = useScrollGrab({ inner: '.menu-results' });
  const query = normalize(search.trim());
  const visible = query ? allItems.filter((item) =>
    normalize([item.name, item.description, item.category].filter(Boolean).join(' ')).includes(query)) : items;

  return (
    <section {...grab} aria-label="Produtos cadastrados" className="menu-management">
      <MenuFilters group={activeGroup} category={activeCategory} categories={categories} search={search} onSearch={setSearch}
        onGroup={(group) => { setSearch(''); setActiveGroup(group); }}
        onCategory={(category) => { setSearch(''); setActiveCategory(category); }} />
      {error && <p role="alert" className="lost-error">{error}</p>}
      <p className="lost-count" role="status">{!isLoading && !isError && visible.length + (visible.length === 1 ? ' produto' : ' produtos')}</p>
      <div className="menu-manage-row menu-manage-head" aria-hidden="true">
        <span>Produto</span><span>Seção</span><span>Preço</span><span>Status</span><span>Ações</span>
      </div>
      <div className="menu-results" tabIndex={visible.length ? 0 : undefined} role="region" aria-label="Resultados do cardápio">
        {isLoading ? <div className="history-state" role="status"><Loader2 size={24} className="motion-safe:animate-spin" aria-hidden="true" /> Carregando cardápio</div>
          : isError ? <div className="history-state" role="alert"><AlertCircle size={24} aria-hidden="true" /> Não foi possível carregar o cardápio.
            <button type="button" className="history-filter" onClick={onRetry}>Tentar novamente</button>
          </div> : !visible.length ? <div className="history-state"><Search size={24} aria-hidden="true" /><p>Nenhum produto nesta seleção.</p></div>
            : <ul className="menu-manage-list">
              {visible.map((item) => {
                const enabled = item.manualAvailable ?? item.isAvailable;
                const status = item.isDraft ? 'Rascunho' : !enabled ? 'Pausado' : item.stockUnavailable ? 'Sem saldo' : 'À venda';
                return <li key={item.id} className="menu-row-frame">
                  <div className="menu-manage-row">
                    <div className="menu-row-product">
                      <span className="lost-thumb">{item.imageBase64
                        ? <img src={item.imageBase64} alt="" loading="lazy" draggable={false} />
                        : <Coffee size={17} aria-hidden="true" />}</span>
                      <div className="min-w-0">
                        <strong className="lost-ellipsis" title={item.name}>{item.name}</strong>
                        {item.description && <span className="lost-ellipsis text-work-muted text-xs" title={item.description}>{item.description}</span>}
                      </div>
                    </div>
                    <div className="menu-row-section"><span className="lost-ellipsis" title={item.category}>{item.category}</span><span className="text-xs text-work-muted">{item.group}</span></div>
                    <div className="menu-row-price tabular">
                      <span>{item.price != null ? money.format(item.price) : 'Sem preço'}</span>
                      {item.vipPrice != null && <span className="text-xs text-work-muted">VIP {money.format(item.vipPrice)}</span>}
                    </div>
                    <span className="menu-row-status" data-selling={item.isAvailable}>{status}</span>
                    <div className="lost-actions menu-row-actions">
                      <button type="button" className="lost-icon" aria-label={'Editar ' + item.name} title="Editar"
                        onClick={() => onEdit(item)}><Edit2 size={15} aria-hidden="true" /></button>
                      <button type="button" className="lost-icon" disabled={item.isDraft || isTogglePending}
                        aria-label={(enabled ? 'Pausar ' : 'Liberar ') + item.name} title={enabled ? 'Pausar venda' : 'Liberar venda'}
                        onClick={() => onToggleAvailability(item.id)}>
                        {enabled ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                      </button>
                      <button type="button" className="lost-icon" aria-label={'Excluir ' + item.name} title="Excluir"
                        disabled={isDeletePending} onClick={() => setItemToDelete(item.id)}><Trash2 size={15} aria-hidden="true" /></button>
                    </div>
                  </div>
                  {itemToDelete === item.id && <div className="lost-confirm menu-delete-confirm" role="group" aria-label="Confirmar exclusão"
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setItemToDelete(null); }
                    }}>
                    <p>Retirar <strong>{item.name}</strong> do cardápio?</p>
                    <div>
                      <button type="button" className="voucher-secondary" autoFocus onClick={() => setItemToDelete(null)}>Cancelar</button>
                      <button type="button" className="btn-primary" disabled={isDeletePending}
                        onClick={() => { onDelete(item.id); setItemToDelete(null); }}>Confirmar</button>
                    </div>
                  </div>}
                </li>;
              })}
            </ul>}
      </div>
    </section>
  );
}
