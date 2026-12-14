import { useRef, useState } from 'react';
import { Upload, Loader2, Trash2, Image as ImageIcon } from 'lucide-react';
import { uploadMarketingImage } from './useMarketing';

export function SiteImageField({ label, value, onChange, hint = '' }) {
  const inputRef = useRef(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploading(true);
    setUploadError('');
    try {
      const result = await uploadMarketingImage(file);
      onChange(result.url || '');
    } catch (err) {
      setUploadError(err.response?.data?.error || 'Erro ao enviar imagem.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-xs font-semibold text-ink-muted">{label}</label>}

      <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-solid-panel border border-solid-border-strong">
        <div className="w-16 h-12 rounded-xl bg-solid-card border border-solid-border overflow-hidden flex items-center justify-center shrink-0">
          {value ? (
            <img src={value} alt={label || 'Prévia'} className="w-full h-full object-cover" />
          ) : (
            <ImageIcon size={18} className="opacity-35 text-ink" />
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <input
            type="text"
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Envie uma imagem ou cole a URL..."
            className="pos-input h-8! text-[11px]! font-mono px-2.5!"
          />
          {hint && <span className="text-[10px] text-ink-muted truncate">{hint}</span>}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
            className="h-9 px-3 rounded-xl bg-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-50"
          >
            {isUploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            <span className="hidden sm:inline">Enviar</span>
          </button>

          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="w-9 h-9 rounded-xl bg-solid-card border border-solid-border hover:bg-danger hover:text-white text-ink-muted flex items-center justify-center cursor-pointer transition-colors"
              title="Remover imagem"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {uploadError && <span className="text-[11px] font-bold text-danger">{uploadError}</span>}
    </div>
  );
}