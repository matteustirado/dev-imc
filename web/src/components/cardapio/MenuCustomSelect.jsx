import { useRef, useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';

export function MenuCustomSelect({ label, value, options, onChange }) {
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
    if (e.button !== 0) return;
    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.pageY - listRef.current.offsetTop;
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
    const y = e.pageY - listRef.current.offsetTop;
    const walk = (y - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true; 
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };
  const handleOptionClick = (opt, e) => {
    if (drag.current.dragged) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onChange(opt);
    setIsOpen(false);
  };

  return (
    <div className="flex flex-col gap-1.5 relative" ref={ref}>
      <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
        {label}
      </label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`select-trigger w-full h-11 rounded-xl bg-solid-card border text-ink px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between cursor-pointer ${isOpen ? 'border-accent bg-solid-panel' : 'border-solid-border-strong hover:border-ink/30'}`}
      >
        <span className="truncate pr-2">{value}</span>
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
          {options.map(opt => (
            <button
              key={opt}
              type="button"
              onClick={(e) => handleOptionClick(opt, e)}
              className={`dropdown-item ${value === opt ? 'active' : ''}`}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}