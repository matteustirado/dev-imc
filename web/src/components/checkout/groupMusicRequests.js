const isMusicRequest = (item) => Boolean(item.orderItemId && String(item.label || '').trim().normalize('NFC').toLocaleLowerCase('pt-BR') === 'pedido de música');

export function groupMusicRequests(items, pendingVoids = {}, approvedVoids = {}) {
  const groups = new Map();
  const rows = [];
  for (const item of items) {
    const voidKey = `${item.checkInId}:${item.orderItemId || item.id}`;
    if (!isMusicRequest(item) || item.isCanceled || pendingVoids[voidKey] || approvedVoids[voidKey]) {
      rows.push(item);
      continue;
    }
    const key = `music:${item.checkInId}`;
    let group = groups.get(key);
    if (!group) {
      group = { uid: key, musicGroup: true, label: item.label, comandaCode: item.comandaCode, requests: [], qty: 0, subtotal: 0 };
      groups.set(key, group);
      rows.push(group);
    }
    group.requests.push(item);
    group.qty += Number(item.qty || 0);
    group.subtotal += Number(item.subtotal || 0);
  }
  return rows.map((row) => row.musicGroup && row.requests.length === 1 ? row.requests[0] : row);
}
