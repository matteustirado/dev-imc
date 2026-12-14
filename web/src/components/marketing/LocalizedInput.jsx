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
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {label ? (
          <label className="text-xs font-semibold text-ink-muted">
            {label}
            {required && <span className="text-danger ml-0.5">*</span>}
          </label>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-solid-panel border border-solid-border rounded-lg p-0.5">
            {LANGS.map((lang) => {
              const isSelected = activeLang === lang.key;
              const isFilled = Boolean(normalized[lang.key]?.trim());
              return (
                <button
                  key={lang.key}
                  type="button"
                  onClick={() => setActiveLang(lang.key)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                    isSelected
                      ? 'bg-accent text-white shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <span>{lang.label}</span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isFilled
                        ? isSelected
                          ? 'bg-white'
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
            className="h-6 px-2 rounded-lg bg-accent-soft/70 hover:bg-accent hover:text-white text-accent text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-35"
          >
            {isTranslating ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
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
          className="pos-input py-2.5! px-3.5! rounded-2xl! text-xs font-medium resize-y min-h-18"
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
          className="pos-input h-10! text-xs! font-semibold"
        />
      )}
    </div>
  );
}