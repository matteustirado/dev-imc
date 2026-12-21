export function guestBlockSearch(name, management = false) {
  const term = name.trim();
  if (!term && management) return '';
  return /^[\p{L}\p{M}\d\s.'’\-]+$/u.test(term) && (term.match(/\p{L}/gu)?.length ?? 0) >= (management ? 3 : 2) && term.length <= 100
    ? term : null;
}
