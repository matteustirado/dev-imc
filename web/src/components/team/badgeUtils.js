function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadBadgeSvg(member, companyName = "Ipanema Men's Club") {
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
  <text x="32" y="82" fill="#ffffff" font-family="sans-serif" font-size="18" font-weight="900" letter-spacing="1.5">${escapeXml(companyName.toUpperCase())}</text>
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
