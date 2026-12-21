export const isNfcTagName = (value) => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase() === 'TAG NFC';

export const MENU_GROUPS = ['Bebidas', 'Alimentação', 'Adicionais', 'Serviços'];

export function normalizeCategory(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').normalize('NFC');
}

export function getMenuCategories(entries = [], group) {
  return [...new Set(entries
    .filter((entry) => group === undefined || entry.group === group)
    .map(({ category }) => normalizeCategory(category))
    .filter((name) => name && !/^todos$/i.test(name)))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
