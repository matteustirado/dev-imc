import { Delete, Check } from 'lucide-react';

const SEARCH_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
];

export function JukeboxSearchKeyboard({ value, onChange, onClose }) {
  const append = (char) => {
    if (value.length >= 40) return;
    onChange(`${value}${char}`);
  };

  return (
    <div className="bg-black/70 backdrop-blur-xl border-t border-white/15 p-3 flex flex-col gap-1.5 shrink-0 animate-in slide-in-from-bottom-2 duration-200 select-none">
      {SEARCH_ROWS.map((row, idx) => (
        <div key={idx} className="flex items-center justify-center gap-1.5">
          {row.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => append(key)}
              className="flex-1 h-10 rounded-xl bg-white/10 hover:bg-white/20 active:bg-accent active:text-black border border-white/10 text-white font-bold text-sm flex items-center justify-center cursor-pointer touch-manipulation"
            >
              {key}
            </button>
          ))}
        </div>
      ))}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onChange('')}
          className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white/80 font-bold text-xs cursor-pointer touch-manipulation"
        >
          Limpar
        </button>
        <button
          type="button"
          onClick={() => append(' ')}
          className="flex-1 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white font-bold text-xs cursor-pointer touch-manipulation"
        >
          Espaço
        </button>
        <button
          type="button"
          onClick={() => onChange(value.slice(0, -1))}
          className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer touch-manipulation"
        >
          <Delete size={15} />
          <span>Apagar</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="btn-primary h-10! px-5! rounded-xl! text-xs! font-black flex items-center gap-1.5 cursor-pointer touch-manipulation"
        >
          <Check size={15} />
          <span>Pronto</span>
        </button>
      </div>
    </div>
  );
}
