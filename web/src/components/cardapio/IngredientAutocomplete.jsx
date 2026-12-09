import { useRef, useState, useEffect } from 'react';
import { Trash2 } from 'lucide-react';

export function IngredientAutocomplete({ value, onChange, onRemove, stockItems = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState(value);
  const ref = useRef(null);

  useEffect(() => { setSearch(value); }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = stockItems.filter(item => item.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="flex-1 relative flex items-center gap-2" ref={ref}>
      <input
        type="text"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        placeholder="Ex: Rum, Coca-Cola, Limão Tahiti..."
        className="pos-input h-10! flex-1 font-semibold"
      />
      <button
        type="button"
        onClick={onRemove}
        className="w-10 h-10 rounded-xl bg-solid-panel hover:bg-danger hover:text-white border border-solid-border-strong text-ink-muted transition-colors flex items-center justify-center cursor-pointer shrink-0"
      >
        <Trash2 size={16} />
      </button>

      {isOpen && search && filtered.length > 0 && (
        <div className="dropdown-content no-scrollbar z-50">
          {filtered.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSearch(item.name);
                onChange(item.name);
                setIsOpen(false);
              }}
              className="dropdown-item"
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}