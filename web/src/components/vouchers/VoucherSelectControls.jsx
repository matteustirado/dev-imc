import { useRef, useState, useEffect } from 'react';
import { ChevronDown, Search } from 'lucide-react';

export function VoucherCustomSelect({ label, value, options, onChange, icon }) {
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
    <div className="flex flex-col gap-1.5 relative" ref={ref}>
      <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
        {icon} {label}
      </label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer ${isOpen ? 'border-accent bg-solid-panel' : ''}`}
      >
        <span className="truncate pr-2">{selectedOption ? selectedOption.label : 'Selecione...'}</span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
      </button>
      {isOpen && (
        <div
          ref={listRef}
          onPointerDown={handlePointerDown}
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

export function VoucherMenuAutocomplete({ value, onChange, onSelect, menuItems = [] }) {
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

  const filtered = menuItems.filter((item) => item.name.toLowerCase().includes((value || '').toLowerCase()));

  return (
    <div className="flex flex-col gap-1.5 relative w-full" ref={ref}>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-ink-muted">
          <Search size={14} />
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder="Buscar produto no cardápio..."
          className="pos-input h-11 pl-9 text-[13px] font-semibold relative z-10"
        />
      </div>
      {isOpen && filtered.length > 0 && (
        <div
          ref={listRef}
          onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
          onPointerUp={handlePointerUp}
          onPointerMove={handlePointerMove}
          className="dropdown-content no-scrollbar z-50"
        >
          {filtered.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={(e) => {
                if (drag.current.dragged) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                e.preventDefault();
                e.stopPropagation();
                onSelect(opt);
                setIsOpen(false);
              }}
              className="dropdown-item flex items-center justify-between"
            >
              <span className="font-bold truncate">{opt.name}</span>
              <span className="text-[10px] opacity-60 shrink-0 ml-2">{opt.category}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}