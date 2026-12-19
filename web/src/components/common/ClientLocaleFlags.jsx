import { normalizeClientLocale } from '../../utils/clientDisplayI18n';

export function FlagBR({ className = '' }) {
  return (
    <svg viewBox="0 0 32 18" className={className} aria-hidden="true">
      <rect width="32" height="18" fill="#009B3A" />
      <polygon points="16,2 29,9 16,16 3,9" fill="#FFDF00" />
      <circle cx="16" cy="9" r="3.9" fill="#002776" />
      <path
        d="M12.3 8.4 Q16 7.3 19.7 9.5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.8"
      />
    </svg>
  );
}

export function FlagUS({ className = '' }) {
  return (
    <svg viewBox="0 0 32 18" className={className} aria-hidden="true">
      <rect width="32" height="18" fill="#FFFFFF" />
      <rect y="0" width="32" height="1.39" fill="#B22234" />
      <rect y="2.77" width="32" height="1.39" fill="#B22234" />
      <rect y="5.54" width="32" height="1.39" fill="#B22234" />
      <rect y="8.31" width="32" height="1.39" fill="#B22234" />
      <rect y="11.08" width="32" height="1.39" fill="#B22234" />
      <rect y="13.85" width="32" height="1.39" fill="#B22234" />
      <rect y="16.62" width="32" height="1.39" fill="#B22234" />
      <rect width="13.5" height="9.7" fill="#3C3B6E" />
      <circle cx="2.4" cy="2.1" r="0.6" fill="#FFFFFF" />
      <circle cx="5.3" cy="2.1" r="0.6" fill="#FFFFFF" />
      <circle cx="8.2" cy="2.1" r="0.6" fill="#FFFFFF" />
      <circle cx="11.1" cy="2.1" r="0.6" fill="#FFFFFF" />
      <circle cx="3.85" cy="4.85" r="0.6" fill="#FFFFFF" />
      <circle cx="6.75" cy="4.85" r="0.6" fill="#FFFFFF" />
      <circle cx="9.65" cy="4.85" r="0.6" fill="#FFFFFF" />
      <circle cx="2.4" cy="7.6" r="0.6" fill="#FFFFFF" />
      <circle cx="5.3" cy="7.6" r="0.6" fill="#FFFFFF" />
      <circle cx="8.2" cy="7.6" r="0.6" fill="#FFFFFF" />
      <circle cx="11.1" cy="7.6" r="0.6" fill="#FFFFFF" />
    </svg>
  );
}

export function FlagES({ className = '' }) {
  return (
    <svg viewBox="0 0 32 18" className={className} aria-hidden="true">
      <rect width="32" height="18" fill="#AA151B" />
      <rect y="4.5" width="32" height="9" fill="#F1BF00" />
      <rect x="7.2" y="7" width="2.8" height="4" rx="0.6" fill="#AA151B" />
      <rect x="7.7" y="6" width="1.8" height="0.9" fill="#C9A86A" />
    </svg>
  );
}

const CLIENT_LOCALES = [
  { code: 'pt', label: 'Português (Brasil)', Flag: FlagBR },
  { code: 'en', label: 'English', Flag: FlagUS },
  { code: 'es', label: 'Español', Flag: FlagES }
];

export function ClientLocaleFlags({ value = 'pt', onChange, className = '' }) {
  const current = normalizeClientLocale(value);

  return (
    <div
      role="radiogroup"
      aria-label="Idioma do cliente"
      className={`h-14 px-2 rounded-2xl bg-current/5 border border-current/15 flex items-center gap-1.5 shrink-0 ${className}`}
    >
      {CLIENT_LOCALES.map(({ code, label, Flag }) => {
        const isSelected = current === code;
        return (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={label}
            title={label}
            onClick={() => onChange(code)}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer border ${
              isSelected
                ? 'bg-accent/20 border-accent ring-1 ring-accent/50 shadow-sm opacity-100 scale-105'
                : 'bg-transparent border-transparent opacity-45 hover:opacity-85 hover:bg-current/5'
            }`}
          >
            <Flag className="aspect-video w-6.5 rounded-[3px] object-cover shadow-xs" />
          </button>
        );
      })}
    </div>
  );
}
