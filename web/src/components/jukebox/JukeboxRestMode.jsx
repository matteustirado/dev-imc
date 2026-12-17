import { useState } from 'react';
import {
  ArrowLeft,
  Sparkles,
  Delete,
  Send,
  Loader2,
  Clock,
  AlertTriangle
} from 'lucide-react';

const TEXT_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '-', '&']
];

const NUM_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['+', '0', 'BACK']
];

function formatMinutesLabel(min) {
  if (min === null || min === undefined) return null;
  const hh = String(Math.floor(min / 60)).padStart(2, '0');
  const mm = String(min % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function JukeboxRestMode({
  settings,
  suggestionMutation,
  onCancel
}) {
  const [activeField, setActiveField] = useState('artist');
  const [artist, setArtist] = useState('');
  const [title, setTitle] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [error, setError] = useState('');

  const startLabel = formatMinutesLabel(settings?.jukeboxStartMinute);
  const endLabel = formatMinutesLabel(settings?.jukeboxEndMinute);

  const updateActiveValue = (updater) => {
    setError('');
    if (activeField === 'artist') setArtist((prev) => updater(prev, 120));
    else if (activeField === 'title') setTitle((prev) => updater(prev, 120));
    else setWhatsapp((prev) => updater(prev, 20));
  };

  const handleKeyPress = (key) => {
    if (suggestionMutation.isPending) return;
    if (key === 'BACK') {
      updateActiveValue((prev) => prev.slice(0, -1));
      return;
    }
    updateActiveValue((prev, max) => (prev.length >= max ? prev : `${prev}${key}`));
  };

  const handleSpace = () => {
    if (activeField === 'whatsapp' || suggestionMutation.isPending) return;
    updateActiveValue((prev, max) => (prev.length >= max ? prev : `${prev} `));
  };

  const handleClearField = () => {
    if (suggestionMutation.isPending) return;
    updateActiveValue(() => '');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!artist.trim() || !title.trim()) {
      setError('Informe o artista e o nome da música.');
      return;
    }

    setError('');
    suggestionMutation.mutate(
      {
        artist: artist.trim(),
        title: title.trim(),
        whatsapp: whatsapp.trim() || null
      },
      {
        onError: (err) => {
          setError(err.response?.data?.error || 'Erro ao enviar sugestão.');
        }
      }
    );
  };

  return (
    <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-4 md:p-6 animate-in fade-in duration-500 select-none">
      <div className="surface-glass rounded-4xl p-6 md:p-7 max-w-3xl w-full flex flex-col gap-4 shadow-2xl border border-white/20 relative">
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-5 left-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          title="Voltar à tela inicial"
        >
          <ArrowLeft size={18} />
        </button>

        <div className="flex flex-col items-center text-center gap-1.5 px-10">
          <div className="w-12 h-12 rounded-2xl bg-accent/20 border border-accent/40 text-accent flex items-center justify-center">
            <Sparkles size={24} />
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            Sugira uma Música para o Acervo
          </h2>
          <p className="text-white/65 text-xs md:text-sm max-w-xl">
            Os pedidos ao vivo na Jukebox estão pausados agora
            {startLabel && endLabel ? ` (liberados das ${startLabel} às ${endLabel})` : ''}. Deixe sua sugestão para o nosso DJ!
          </p>
          {startLabel && endLabel && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-sky-300 mt-0.5">
              <Clock size={12} /> Jukebox ao vivo: {startLabel} às {endLabel}
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div
              onClick={() => setActiveField('artist')}
              className={`p-3 rounded-2xl bg-black/50 border transition-all cursor-pointer ${
                activeField === 'artist' ? 'border-accent ring-2 ring-accent/40' : 'border-white/15'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/50 block">
                Artista *
              </span>
              <input
                type="text"
                readOnly
                inputMode="none"
                value={artist}
                placeholder="Ex: Anitta"
                className="w-full bg-transparent text-white font-bold text-sm outline-none mt-1 placeholder:text-white/30"
              />
            </div>

            <div
              onClick={() => setActiveField('title')}
              className={`p-3 rounded-2xl bg-black/50 border transition-all cursor-pointer ${
                activeField === 'title' ? 'border-accent ring-2 ring-accent/40' : 'border-white/15'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/50 block">
                Música *
              </span>
              <input
                type="text"
                readOnly
                inputMode="none"
                value={title}
                placeholder="Ex: Envolver"
                className="w-full bg-transparent text-white font-bold text-sm outline-none mt-1 placeholder:text-white/30"
              />
            </div>

            <div
              onClick={() => setActiveField('whatsapp')}
              className={`p-3 rounded-2xl bg-black/50 border transition-all cursor-pointer ${
                activeField === 'whatsapp' ? 'border-accent ring-2 ring-accent/40' : 'border-white/15'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/50 block">
                WhatsApp (opcional)
              </span>
              <input
                type="text"
                readOnly
                inputMode="none"
                value={whatsapp}
                placeholder="21 99999-9999"
                className="w-full bg-transparent text-white font-bold text-sm outline-none mt-1 placeholder:text-white/30"
              />
            </div>
          </div>

          {error && (
            <div className="px-4 py-2 rounded-xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center justify-center gap-2">
              <AlertTriangle size={14} />
              <span>{error}</span>
            </div>
          )}

          <div className="w-full rounded-3xl bg-black/40 border border-white/15 p-3 flex flex-col gap-2">
            {activeField === 'whatsapp' ? (
              <div className="max-w-xs mx-auto w-full flex flex-col gap-2">
                {NUM_ROWS.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-2">
                    {row.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleKeyPress(key)}
                        className="h-12 rounded-xl bg-white/10 hover:bg-white/20 active:bg-accent active:text-black border border-white/10 text-white font-bold text-lg flex items-center justify-center cursor-pointer touch-manipulation"
                      >
                        {key === 'BACK' ? <Delete size={18} /> : key}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <>
                {TEXT_ROWS.map((row, rowIndex) => (
                  <div key={rowIndex} className="flex items-center justify-center gap-1.5">
                    {row.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleKeyPress(key)}
                        className="flex-1 h-10 md:h-11 min-w-0 rounded-xl bg-white/10 hover:bg-white/20 active:bg-accent active:text-black border border-white/10 text-white font-bold text-sm md:text-base flex items-center justify-center cursor-pointer touch-manipulation"
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                ))}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleClearField}
                    className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white/80 font-bold text-xs cursor-pointer touch-manipulation"
                  >
                    Limpar campo
                  </button>
                  <button
                    type="button"
                    onClick={handleSpace}
                    className="flex-1 h-11 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white font-bold text-xs cursor-pointer touch-manipulation"
                  >
                    Espaço
                  </button>
                  <button
                    type="button"
                    onClick={() => handleKeyPress('BACK')}
                    className="h-11 px-5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <Delete size={16} />
                    <span>Apagar</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="submit"
            disabled={!artist.trim() || !title.trim() || suggestionMutation.isPending}
            className="btn-primary w-full h-13! rounded-2xl! text-sm! font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            {suggestionMutation.isPending ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
            <span>Enviar Sugestão para o DJ</span>
          </button>
        </form>
      </div>
    </div>
  );
}
