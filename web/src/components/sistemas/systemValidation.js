function money(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return false;
  const n=Number(text.replace(',', '.'));
  return Number.isFinite(n) && n >= 0;
}
const time = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}
export function validateSystemDraft(draft, baseline, rulesUnchanged) {
  const changed = key => draft[key] !== baseline[key];
  if ((changed('basePrice') || (draft.singlePriceEnabled && changed('singlePriceEnabled'))) && !money(draft.basePrice)) return 'Informe uma tarifa base válida.';
  if (draft.immediateDiscountActive && (changed('immediateDiscountActive') || changed('immediateDiscountValue'))) {
    const n=Number(String(draft.immediateDiscountValue).replace(',', '.'));
    if (!money(draft.immediateDiscountValue) || n > 100) return 'Informe um desconto entre 0 e 100%.';
  }
  for (const [flag, field, label] of [['lostCardFeeActive','lostCardFeeValue','taxa por perda'],['consumptionLimitActive','consumptionLimitValue','limite de consumo']]) {
    if (draft[flag] && (changed(flag) || changed(field)) && !money(draft[field])) return 'Informe um valor válido para ' + label + '.';
  }
  if (draft.returnsEnabled && (changed('returnsEnabled') || changed('returnTimeLimit')) && String(draft.returnTimeLimit ?? '') !== '' && !/^\d+$/.test(String(draft.returnTimeLimit || ''))) return 'Informe o tempo máximo de retorno em minutos.';
  for (const field of ['debitCardFeeRate','creditCardFeeRate']) {
    if (changed(field) && String(draft[field] ?? '').trim() !== '' && (!money(draft[field]) || Number(String(draft[field]).replace(',', '.')) > 100)) return 'Informe uma taxa entre 0 e 100% para débito/crédito.';
  }
  if (draft.cashDrawerLimitActive && (changed('cashDrawerLimitActive') || changed('cashDrawerLimitValue')) && (!money(draft.cashDrawerLimitValue) || Number(String(draft.cashDrawerLimitValue).replace(',', '.')) <= 0 || Number(String(draft.cashDrawerLimitValue).replace(',', '.')) > 9999999999.99)) return 'Informe um limite de dinheiro em caixa maior que zero.';
  if (!rulesUnchanged) {
    for (const rule of draft.scheduleRules || []) if (!rule.weekdays?.length || !time(rule.start) || !time(rule.end) || !money(rule.price)) return 'Complete os dias, os horários e o valor de cada regra semanal.';
    for (const rule of draft.holidayWindows || []) if (!time(rule.start) || !time(rule.end) || !money(rule.price)) return 'Complete os horários e o valor de cada faixa de feriado.';
    const seen = new Set();
    for (const item of draft.holidayDates || []) {
      if (!validDate(item.date) || seen.has(item.date)) return 'Confira as datas especiais e retire datas repetidas.';
      seen.add(item.date);
    }
  }
  return '';
}
