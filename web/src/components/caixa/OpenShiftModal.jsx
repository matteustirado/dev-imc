import { useState } from 'react';
import { Wallet, Loader2, Plus, Monitor } from 'lucide-react';
import { api } from '../../services/api';

const TERMINAL_PRESETS = ['Caixa Principal', 'Caixa 2', 'Caixa 3'];

function sanitizeNonNegativeDecimal(raw) {
  const normalized = String(raw ?? '').replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  if (parts.length <= 1) return normalized;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

export function OpenShiftModal({ onSuccess }) {
  const [balance, setBalance] = useState('');
  const [posTerminal, setPosTerminal] = useState('Caixa Principal');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const quickValues = [100, 300, 500, 1000];

  const handleQuickAdd = (value) => {
    const current = parseFloat(balance) || 0;
    setBalance((current + value).toFixed(2));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    const cleanStr = sanitizeNonNegativeDecimal(balance);
    const initialBalance = cleanStr === '' ? 0 : parseFloat(cleanStr);

    if (!Number.isFinite(initialBalance) || initialBalance < 0) {
      setError('Insira um valor válido maior ou igual a zero para o fundo de caixa.');
      setIsLoading(false);
      return;
    }

    const cleanTerminal = posTerminal.trim() || 'Caixa Principal';

    try {
      const response = await api.post('/shifts/open', {
        initialBalance,
        posTerminal: cleanTerminal
      });

      onSuccess(response.data.shift);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao abrir o turno.');
      setIsLoading(false);
    }
  };

  return (
    <div className="surface-glass w-full max-w-md rounded-3xl p-6 relative flex flex-col gap-6 animate-in zoom-in-95 duration-300">

      <div className="flex flex-col items-center text-center">
        <div className="w-12 h-12 rounded-full icon-sky flex items-center justify-center mb-3">
          <Wallet size={24} strokeWidth={2.5} />
        </div>
        <h2 className="text-xl font-bold tracking-tight">Abertura de Turno</h2>
        <p className="text-sm opacity-60 mt-1">
          Identifique o caixa e defina o fundo inicial para iniciar a operação.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label className="text-[13px] font-semibold opacity-70 flex items-center gap-1.5">
            <Monitor size={14} /> Identificação do Caixa / Gaveta
          </label>
          <div className="grid grid-cols-3 gap-2">
            {TERMINAL_PRESETS.map((preset) => {
              const selected = posTerminal === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPosTerminal(preset)}
                  className={`h-9 px-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer truncate ${
                    selected
                      ? 'bg-accent text-white border-accent shadow-sm'
                      : 'bg-current/5 border-current/15 opacity-75 hover:opacity-100'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={posTerminal}
            onChange={(e) => setPosTerminal(e.target.value)}
            maxLength={80}
            placeholder="Ex: Caixa Principal, Recepção 2..."
            className="pos-input h-11! text-sm font-semibold text-center"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-[13px] font-semibold opacity-70">
            Fundo de Caixa (R$)
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={balance}
            onChange={(e) => setBalance(sanitizeNonNegativeDecimal(e.target.value))}
            placeholder="0.00"
            className="pos-input text-2xl font-bold py-3 text-center tabular-nums"
            autoFocus
          />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {quickValues.map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => handleQuickAdd(val)}
              className="btn-secondary py-2"
            >
              <Plus size={12} className="opacity-70" />
              {val}
            </button>
          ))}
        </div>

        {error && (
          <div className="text-[13px] font-semibold text-danger bg-danger-soft p-3 rounded-xl text-center">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full py-3 mt-2"
        >
          {isLoading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            'Abrir Caixa e Iniciar'
          )}
        </button>
      </form>
    </div>
  );
}