export function CopyrightFooter({
  tone = 'over-media',
  showYear = true,
  className = ''
}) {
  const year = new Date().getFullYear();
  const toneClass =
    tone === 'subtle'
      ? 'text-ink-muted/35'
      : 'text-white/35 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]';

  return (
    <p
      className={`w-full text-right text-[10.5px] sm:text-[11px] font-medium tracking-wide select-none pointer-events-none leading-none ${toneClass} ${className}`}
    >
      © {showYear ? `${year} ` : ''}Developed by Matteus Tirado - Todos os direitos reservados
    </p>
  );
}