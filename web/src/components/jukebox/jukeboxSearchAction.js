export function getJukeboxSearchAction({ query, isLoading, matches, selected, suggestOnly, quotaExhausted }) {
  const suggestion = suggestOnly || (!isLoading && Boolean(query.trim()) && matches.length === 0);
  const hasInput = Boolean(query.trim()) && !isLoading;
  if (!hasInput) return { kind: suggestion ? 'suggestion' : 'request', enabled: false };
  if (suggestion) return { kind: 'suggestion', enabled: matches.length === 0 || Boolean(selected) };
  return { kind: 'request', enabled: Boolean(selected && !selected.blockReason && !quotaExhausted) };
}

export function normalizeJukeboxSearch(value) {
  return String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}
