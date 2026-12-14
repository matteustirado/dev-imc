import { useState, useRef } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { translateLocalizedText } from './useMarketing';

const LANGS = [
  { key: 'pt', label: 'PT' },
  { key: 'en', label: 'EN' },
  { key: 'es', label: 'ES' }
];

function normalizeLocalized(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return {
      pt: String(value.pt ?? ''),
      en: String(value.en ?? ''),
      es: String(value.es ?? '')
    };
  }
  const str = String(value ?? '');
  return { pt: str, en: str, es: str };
}

export function LocalizedInput({
  label,
  value,
  onChange,
  multiline = false,
  rows = 3,
  placeholder = '',
  required = false
}) {
  const [activeLang, setActiveLang] = useState('pt');
  const [isTranslating, setIsTranslating] = useState(false);

  const normalized = normalizeLocalized(value);
  const lastAutoPtRef = useRef(normalized.pt);
  const lastAutoEnRef = useRef(normalized.en);
  const lastAutoEsRef = useRef(normalized.es);

  const handleFieldChange = (nextText) => {
    onChange({
      ...normalized,
      [activeLang]: nextText
    });
  };

  const runTranslate = async (forceOverwrite = false) => {
    const ptText = normalized.pt.trim();
    if (!ptText || isTranslating) return;

    setIsTranslating(true);
    try {
      const translated = await translateLocalizedText(ptText);
      const shouldReplaceEn =
        forceOverwrite ||
        !normalized.en.trim() ||
        normalized.en.trim() === lastAutoEnRef.current.trim();
      const shouldReplaceEs =
        forceOverwrite ||
        !normalized.es.trim() ||
        normalized.es.trim() === lastAutoEsRef.current.trim();

      const nextEn = shouldReplaceEn ? translated.en : normalized.en;
      const nextEs = shouldReplaceEs ? translated.es : normalized.es;

      lastAutoPtRef.current = ptText;
      lastAutoEnRef.current = nextEn;
      lastAutoEsRef.current = nextEs;

      onChange({
        pt: normalized.pt,
        en: nextEn,
        es: nextEs
      });
    } catch {
      return;
    } finally {
      setIsTranslating(false);
    }
  };

  const handleBlur = () => {
    if (activeLang !== 'pt') return;
    const ptText = normalized.pt.trim();
    if (!ptText || ptText === lastAutoPtRef.current.trim()) return;
    runTranslate(false);
  };

  const currentText = normalized[activeLang] || '';

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        {label ? (
          <label className="text-xs font-bold text-ink tracking-tight">
            {label}
            {required && <span className="text-danger ml-1">*</span>}
          </label>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-solid-panel border border-solid-border-strong rounded-xl p-1">
            {LANGS.map((lang) => {
              const isSelected = activeLang === lang.key;
              const isFilled = Boolean(normalized[lang.key]?.trim());
              return (
                <button
                  key={lang.key}
                  type="button"
                  onClick={() => setActiveLang(lang.key)}
                  className={`h-6.5 px-2.5 rounded-lg text-[10.5px] font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                      : 'bg-transparent border-transparent text-(--color-ink-muted)! hover:text-(--color-ink)! hover:bg-(--color-solid-card)!'
                  }`}
                >
                  <span>{lang.label}</span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isFilled
                        ? isSelected
                          ? 'bg-emerald-500'
                          : 'bg-emerald-400'
                        : 'bg-current opacity-25'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!normalized.pt.trim() || isTranslating}
            onClick={() => runTranslate(true)}
            title="Gerar tradução automática em EN e ES a partir do Português"
            className="h-8 px-2.5 rounded-xl bg-(--color-solid-card)! border border-(--color-solid-border-strong)! hover:border-(--color-ink)! text-(--color-ink)! text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-35"
          >
            {isTranslating ? <Loader2 size={12} className="animate-spin text-accent" /> : <Sparkles size={12} className="text-accent" />}
            <span>Traduzir</span>
          </button>
        </div>
      </div>

      {multiline ? (
        <textarea
          rows={rows}
          value={currentText}
          onChange={(e) => handleFieldChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={
            activeLang === 'pt'
              ? placeholder || 'Digite em português (EN e ES serão traduzidos automaticamente)...'
              : `Revisão em ${activeLang.toUpperCase()}...`
          }
          className="pos-input py-3! px-4! rounded-2xl! text-[13px] font-medium leading-relaxed resize-y min-h-22"
        />
      ) : (
        <input
          type="text"
          value={currentText}
          onChange={(e) => handleFieldChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={
            activeLang === 'pt'
              ? placeholder || 'Digite em português (gera EN e ES automaticamente)...'
              : `Revisão em ${activeLang.toUpperCase()}...`
          }
          className="pos-input h-11! px-4! rounded-xl! text-[13px]! font-semibold"
        />
      )}
    </div>
  );
}