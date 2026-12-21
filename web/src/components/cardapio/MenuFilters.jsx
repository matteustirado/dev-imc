import { Search, X } from 'lucide-react';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { MENU_GROUPS } from './useMenu';

export function MenuFilters({ group, category, categories = [], onGroup, onCategory, search, onSearch }) {
  const grab = useScrollGrab({ axis: 'x' });
  return (
    <div className="menu-tools">
      <div className="menu-filter-top">
        <select className="pos-input glass-select menu-group" aria-label="Grupo do cardápio" value={group}
          onChange={(event) => onGroup(event.target.value)}>
          {[...new Set([group, ...MENU_GROUPS])].map((option) => <option key={option}>{option}</option>)}
        </select>
        <div className="history-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" className="history-search-input" aria-label="Buscar produto" placeholder="Nome ou descrição"
          value={search} onChange={(event) => onSearch(event.target.value)} />
        {search && <button type="button" className="history-clear" aria-label="Limpar busca"
          onClick={() => onSearch('')}><X size={16} aria-hidden="true" /></button>}
        </div>
      </div>
      <div {...grab} className="menu-categories" role="group" aria-label="Categorias">
        {['Todos', ...categories].map((option) => (
          <button key={option} type="button" className="history-filter" data-grab-option aria-pressed={category === option}
            onClick={() => onCategory(option)}>{option}</button>
        ))}
      </div>
    </div>
  );
}
