import { Delete, Trash2 } from 'lucide-react';

const SEARCH_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ç'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK']
];

export function JukeboxSearchKeyboard({ value, onChange, maxLength = 40 }) {
  const append = (char) => {
    if (value.length >= maxLength) return;
    onChange(`${value}${char}`);
  };

  return (
    <div className="flex flex-col gap-1.5 shrink-0 animate-in slide-in-from-top-1 duration-200 select-none" aria-label="Teclado de busca">
      {SEARCH_ROWS.map((row, idx) => (
        <div key={idx} className="flex items-center justify-center gap-1 sm:gap-1.5">
          {row.map((key) => (
            <button
              key={key}
              type="button"
              aria-label={key === 'BACK' ? 'Apagar' : key}
              onClick={() => key === 'BACK' ? onChange(value.slice(0, -1)) : append(key)}
              className="flex-1 min-w-0 h-10 min-h-10! rounded-md sm:rounded-xl terminal-control active:bg-white/20 text-white font-bold text-sm flex items-center justify-center cursor-pointer touch-manipulation"
            >
              {key === 'BACK' ? <Delete size={18} /> : key}
            </button>
          ))}
        </div>
      ))}
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label="Limpar" title="Limpar" onClick={() => onChange('')}
          className="h-12 w-12 rounded-xl terminal-control grid place-items-center cursor-pointer touch-manipulation">
          <Trash2 size={18} />
        </button>
        <button type="button" onClick={() => append(' ')}
          className="flex-1 h-12 rounded-xl terminal-control text-white/80 font-semibold text-xs cursor-pointer touch-manipulation">
          Espaço
        </button>
      </div>
    </div>
  );
}
