import { Download, Loader2 } from 'lucide-react';
import { useSystem } from '../sistemas/useSystem';

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadBadgeSvg(member, companyName = 'Vórtice Club') {
  const nickname = (member.nickname || member.name || 'COLABORADOR').toUpperCase();
  const fullName = member.name || '';
  const roleLabel = member.position ? `${member.position} - ${member.sector}` : (member.sector || 'GERAL');
  const cpf = member.cpf || '000.000.000-00';
  const birth = member.birthDate || '';
  const initial = nickname.substring(0, 1);

  const avatarPart = member.avatarBase64
    ? `<defs><clipPath id="av"><rect x="130" y="138" width="140" height="140" rx="30"/></clipPath></defs><image href="${member.avatarBase64}" x="130" y="138" width="140" height="140" preserveAspectRatio="xMidYMid slice" clip-path="url(#av)"/>`
    : `<rect x="130" y="138" width="140" height="140" rx="30" fill="#1e293b"/><text x="200" y="226" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="56" font-weight="800">${escapeXml(initial)}</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="620" viewBox="0 0 400 620">
  <rect width="400" height="620" rx="32" fill="#050507"/>
  <rect width="400" height="10" fill="#007aff"/>
  <rect x="166" y="28" width="68" height="10" rx="5" fill="#27272a"/>
  <text x="32" y="82" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="900" letter-spacing="2">${escapeXml(companyName.toUpperCase())}</text>
  <text x="32" y="102" fill="#94a3b8" font-family="sans-serif" font-size="12" font-weight="700" letter-spacing="1">CRACHÁ DE IDENTIFICAÇÃO</text>
  ${avatarPart}
  <text x="200" y="330" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="28" font-weight="900">${escapeXml(nickname.slice(0, 18))}</text>
  <text x="200" y="360" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="16" font-weight="500">${escapeXml(fullName.slice(0, 32))}</text>
  <text x="200" y="390" text-anchor="middle" fill="#38bdf8" font-family="sans-serif" font-size="14" font-weight="800" letter-spacing="1.5">${escapeXml(roleLabel.toUpperCase().slice(0, 32))}</text>
  <rect x="32" y="476" width="336" height="108" rx="18" fill="#111827" stroke="#334155"/>
  <text x="52" y="510" fill="#f8fafc" font-family="monospace" font-size="16" font-weight="700">${escapeXml(cpf)}</text>
  <text x="348" y="510" text-anchor="end" fill="#38bdf8" font-family="monospace" font-size="15" font-weight="700">${escapeXml(birth)}</text>
  <text x="200" y="556" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="15" font-weight="700" letter-spacing="3">${escapeXml(member.nfcHash || 'SEM-NFC')}</text>
</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cracha_${nickname.toLowerCase().replace(/[^a-z0-9]/g, '_')}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export function TeamBadge({ formData, onSave, isPending }) {
  const { state: systemState } = useSystem();
  const companyName = systemState.settings?.companyName || 'Vórtice Club';

  const displayRole = formData.position
    ? `${formData.position} - ${formData.sector}`
    : formData.sector || 'Geral';

  return (
    <div className="h-full flex flex-col p-5 bg-[radial-gradient(circle_at_50%_38%,var(--color-ink-subtle)_0%,transparent_100%)] border border-solid-border rounded-3xl overflow-hidden min-h-0 relative">

      <style>
        {`
          @keyframes floatBadge {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-6px); }
          }
          .animate-badge-float {
            animation: floatBadge 4.8s ease-in-out infinite;
          }
        `}
      </style>

      <div className="w-full flex items-center justify-between mb-3 shrink-0">
        <span className="text-[13px] font-bold text-ink-muted">Crachá (Frente)</span>
      </div>

      <div className="flex-1 w-full flex flex-col items-center justify-center py-1 perspective-distant min-h-0 z-10">
        <div className="relative w-full max-w-65 animate-badge-float transition-transform duration-200">
          <div className="w-12 h-3 mx-auto -mb-1.5 rounded-[6px_6px_3px_3px] bg-linear-to-b from-ink-muted to-ink border border-solid-border shadow-md relative z-10" />

          <div className="relative w-full h-97.5 rounded-[22px] bg-black border border-white/20 shadow-[0_0_0_2px_rgba(0,122,255,0.15),0_24px_48px_rgba(0,0,0,0.3)] overflow-hidden flex flex-col text-white">
            <div className="h-1.25 w-full shrink-0 bg-accent" />
            <div className="w-9 h-1.5 rounded-full bg-white/20 border border-black/50 mx-auto mt-2.5 shrink-0 shadow-inner" />

            <div className="flex-1 p-[12px_16px_14px] flex flex-col justify-between gap-2.5 overflow-hidden">

              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <span className="text-[12.5px] font-black tracking-[0.12em] text-white uppercase block truncate">{companyName}</span>
                  <span className="text-[9.5px] font-semibold text-white/60 block mt-px uppercase tracking-wide">EQUIPE OPERACIONAL</span>
                </div>
                <div className="w-4.5 h-4.5 shrink-0" />
              </div>

              <div className="flex flex-col items-center text-center gap-1 mt-1 shrink-0">
                <div className="w-20 h-20 rounded-[20px] bg-white/10 border-2 border-white/20 shadow-[0_10px_20px_rgba(0,0,0,0.5)] overflow-hidden flex items-center justify-center text-[24px] font-bold text-white shrink-0">
                  {formData.avatarBase64 ? (
                    <img src={formData.avatarBase64} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span className="opacity-50">{(formData.nickname || formData.name || '?').substring(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <h2 className="text-[18px] font-black tracking-tight leading-tight text-white mt-2 max-w-full truncate uppercase">
                  {formData.nickname || 'APELIDO'}
                </h2>
                <p className="text-[11.5px] font-medium text-white/70 max-w-full truncate">
                  {formData.name || 'Nome Completo'}
                </p>
                <p className="text-[10px] font-bold text-sky-400 mt-0.5 uppercase tracking-widest max-w-full truncate">
                  {displayRole}
                </p>
              </div>

              <div className="w-full p-[10px_12px] bg-white/10 border border-white/20 rounded-xl flex flex-col gap-1.5 mt-auto shrink-0">
                <div className="flex items-center justify-between text-[10.5px] font-mono font-medium">
                  <span className="text-white/90 tracking-wide">{formData.cpf || '000.000.000-00'}</span>
                  <span className="text-sky-400/90">{formData.birthDate || 'DD/MM/AAAA'}</span>
                </div>

                <div className="w-full h-5.5 opacity-90 shrink-0 mt-0.5">
                  <svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect x="0" y="0" width="3" height="20" fill="#FFFFFF" />
                    <rect x="4" y="0" width="1" height="20" fill="#FFFFFF" />
                    <rect x="7" y="0" width="4" height="20" fill="#FFFFFF" />
                    <rect x="13" y="0" width="2" height="20" fill="#FFFFFF" />
                    <rect x="17" y="0" width="1" height="20" fill="#FFFFFF" />
                    <rect x="20" y="0" width="5" height="20" fill="#FFFFFF" />
                    <rect x="27" y="0" width="2" height="20" fill="#FFFFFF" />
                    <rect x="31" y="0" width="1" height="20" fill="#FFFFFF" />
                    <rect x="34" y="0" width="3" height="20" fill="#FFFFFF" />
                    <rect x="39" y="0" width="2" height="20" fill="#FFFFFF" />
                    <rect x="43" y="0" width="4" height="20" fill="#FFFFFF" />
                    <rect x="49" y="0" width="1" height="20" fill="#FFFFFF" />
                    <rect x="52" y="0" width="2" height="20" fill="#FFFFFF" />
                    <rect x="56" y="0" width="4" height="20" fill="#FFFFFF" />
                    <rect x="62" y="0" width="1" height="20" fill="#FFFFFF" />
                    <rect x="65" y="0" width="3" height="20" fill="#FFFFFF" />
                    <rect x="70" y="0" width="2" height="20" fill="#FFFFFF" />
                    <rect x="74" y="0" width="1" height="20" fill="#FFFFFF" />
                    <rect x="77" y="0" width="4" height="20" fill="#FFFFFF" />
                    <rect x="83" y="0" width="2" height="20" fill="#FFFFFF" />
                    <rect x="87" y="0" width="1" height="20" fill="#FFFFFF" />
                    <rect x="90" y="0" width="3" height="20" fill="#FFFFFF" />
                    <rect x="95" y="0" width="5" height="20" fill="#FFFFFF" />
                  </svg>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>

      <div className="w-full flex items-center gap-2 mt-4 shrink-0 z-20">
        <button
          onClick={() => downloadBadgeSvg(formData, companyName)}
          type="button"
          title="Baixar imagem do crachá"
          className="btn-secondary w-12! h-12! rounded-2xl! shadow-sm cursor-pointer"
        >
          <Download size={20} />
        </button>

        <button
          onClick={onSave}
          disabled={isPending}
          type="button"
          className="btn-primary flex-1 h-12! rounded-2xl! text-[14px] shadow-lg disabled:opacity-50 cursor-pointer"
        >
          {isPending ? <Loader2 size={18} className="animate-spin" /> : formData.id ? 'Salvar Alterações' : 'Concluir Cadastro'}
        </button>
      </div>

    </div>
  );
}