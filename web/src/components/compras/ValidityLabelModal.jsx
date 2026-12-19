import { useState } from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import {
  LABEL_SIZE_PRESETS,
  getSavedLabelSize,
  setSavedLabelSize,
  formatLabelDateTime,
  formatLabelDateOnly,
  printValidityLabel
} from '../common/validityLabelPrinter';

export function ValidityLabelModal({ lot, onClose, onPrinted }) {
  const [size, setSize] = useState(() => getSavedLabelSize());
  const [copies, setCopies] = useState(1);
  const [printedFeedback, setPrintedFeedback] = useState(false);

  if (!lot) return null;

  const activePresetKey = `${size.widthMm}x${size.heightMm}`;
  const originLabel = lot.origin === 'PRODUCED' ? 'PRODUZIDO' : 'ABERTO / MANIPULADO';

  const handleSelectSize = (preset) => {
    const saved = setSavedLabelSize({ widthMm: preset.widthMm, heightMm: preset.heightMm });
    setSize(saved);
  };

  const handlePrint = () => {
    printValidityLabel(lot, { copies, size });
    onPrinted?.(lot.id);
    setPrintedFeedback(true);
    setTimeout(() => setPrintedFeedback(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-90 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-lg flex flex-col gap-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-solid-border pb-3">
          <div>
            <h3 className="text-base font-black text-ink">Etiqueta de Validade</h3>
            <p className="text-xs text-ink-muted">
              Padrão dedicado {size.widthMm}×{size.heightMm}mm · Impressões anteriores: {lot.labelPrintedCount || 0}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex items-center justify-center p-4 rounded-2xl bg-solid-panel border border-solid-border">
          <div
            className="bg-white text-black rounded-lg border-2 border-black shadow-lg p-3.5 flex flex-col justify-between select-none"
            style={{
              width: '320px',
              aspectRatio: `${size.widthMm} / ${size.heightMm}`
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="bg-black text-white text-[10px] font-black px-2 py-0.5 rounded-xs tracking-wider">
                {originLabel}
              </span>
              <span className="font-mono text-[10px] font-bold">LOTE {lot.lotCode}</span>
            </div>

            <div className="text-[15px] font-black uppercase leading-tight line-clamp-2 my-1">
              {lot.itemName}
            </div>

            <div className="grid grid-cols-[1fr_1.15fr] gap-2">
              <div className="border border-black rounded-sm px-2 py-1 flex flex-col">
                <span className="text-[8px] font-bold uppercase tracking-wider">
                  {lot.origin === 'PRODUCED' ? 'Fab.' : 'Abert.'}
                </span>
                <span className="font-mono text-[11px] font-extrabold">
                  {formatLabelDateTime(lot.manufacturedAt)}
                </span>
              </div>
              <div className="bg-black text-white rounded-sm px-2 py-1 flex flex-col">
                <span className="text-[8px] font-bold uppercase tracking-wider">
                  Validade ({lot.shelfLifeDays}d)
                </span>
                <span className="font-mono text-[13px] font-black">
                  {formatLabelDateOnly(lot.expiresAt)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] font-bold border-t border-dashed border-black pt-1 mt-1">
              <span className="truncate">{lot.storageCondition || 'Refrigerado 2–8 °C'}</span>
              <span className="shrink-0 ml-2">{lot.initialQty} {lot.unitLabel}</span>
            </div>

            <div className="flex items-center justify-between text-[9px] font-semibold opacity-80">
              <span className="truncate">RESP.: {lot.createdByName || 'Operador'}</span>
              <span className="truncate ml-2">{lot.unitName || 'Vórtice'}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Medida da Etiqueta</label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {LABEL_SIZE_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => handleSelectSize(preset)}
                  className={`h-9 px-2.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                    activePresetKey === preset.key
                      ? 'bg-accent text-white border-accent'
                      : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
                  }`}
                >
                  {preset.key.replace('x', '×')}mm
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Cópias</label>
            <input
              type="number"
              min="1"
              max="50"
              value={copies}
              onChange={(e) => setCopies(Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)))}
              className="pos-input h-9 text-center font-black tabular-nums"
            />
          </div>
        </div>

        {printedFeedback && (
          <div className="px-3.5 py-2 rounded-xl bg-success-soft border border-success/30 text-success text-xs font-bold flex items-center gap-2">
            <CheckCircle2 size={14} /> Enviado para a impressora de etiquetas ({copies}× {size.widthMm}×{size.heightMm}mm).
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer size={15} /> Imprimir Etiqueta
          </button>
        </div>
      </div>
    </div>
  );
}
