import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { analyzeVoucherPrompt, VOUCHER_PROMPT_PRESETS } from './voucherPrompt.js';

const get = (id) => analyzeVoucherPrompt(VOUCHER_PROMPT_PRESETS.find((preset) => preset.id === id).prompt, {}, [{ category: 'Drinks' }, { category: 'Cervejas' }]);
const noRestrictions = 'Para todos os clientes, sem data, sem horário, sem limite total e sem limite por cliente.';

test('os cinco exemplos de texto geram rascunhos completos coerentes', () => {
  assert.equal(VOUCHER_PROMPT_PRESETS.length, 5);
  for (const preset of VOUCHER_PROMPT_PRESETS) {
    assert.equal(get(preset.id).progress, 100, preset.id);
    assert.equal(get(preset.id).question, null, preset.id);
  }
  assert.equal(get('birthday_vip').draft.rules.birthdayWindow, 'DAY');
  assert.deepEqual(get('young_vip').draft.weekDays, ['QUI']);
  assert.equal(get('young_vip').draft.rules.maxAge, '25');
  const welcome = get('signup_welcome').draft;
  assert.equal(welcome.rules.signupStartDate, '2027-01-01');
  assert.equal(welcome.rules.maxUsesPerClient, '1');
  assert.equal(welcome.benefitValue, '50');
  assert.equal(welcome.dateStart, '');
  const companion = get('companion').draft;
  assert.equal(companion.code, 'DUPLA');
  assert.equal(companion.type, 'indefinido');
  assert.equal(companion.rules.primaryDiscountPercent, '0');
  assert.equal(companion.rules.companionDiscountPercent, '100');
  assert.equal(companion.rules.groupSize, '2');
  const buy = get('double_friday').draft;
  assert.deepEqual(buy.weekDays, ['SEX']);
  assert.equal(buy.timeStart, '20:00');
  assert.equal(buy.timeEnd, '23:00');
  assert.equal(buy.rules.getQty, '1');
  assert.deepEqual(buy.rules.targetCategories, ['Cervejas', 'Drinks']);
});

test('interpreta texto livre de desconto fixo com valor em reais e janela noturna', () => {
  const result = analyzeVoucherPrompt('Nome: Armário da madrugada. Desconto de R$ 12,50 no armário, com código MADRUGADA. Vale de 01/01/2027 a 15/01/2027 das 22h às 2h. Para todos os clientes; limite total de 20.');
  assert.equal(result.complete, true);
  assert.equal(result.draft.benefitType, 'fixed');
  assert.equal(result.draft.benefitValue, '12.5');
  assert.equal(result.draft.appliesTo, 'LOCKER');
  assert.equal(result.draft.dateEnd, '2027-01-15');
  assert.equal(result.draft.timeEnd, '02:00');
  assert.equal(result.draft.usageLimit, '20');
});

test('pergunta uma coisa por vez, preservando valor e escolhas anteriores', () => {
  const prompt = 'Quero 20% de desconto na conta total.';
  const answers = {};
  let result = analyzeVoucherPrompt(prompt);
  assert.equal(result.question.id, 'name');
  assert.equal(result.draft.benefitValue, '20');
  for (const [id, value] of [['name', 'Conta leve'], ['triggerMode', 'CODE'], ['code', 'leve20'], ['clientCriteriaType', 'NONE'], ['schedule', 'Sem data'], ['hours', 'Sem horário'], ['usageLimit', 'Sem limite']]) {
    assert.equal(result.question.id, id);
    assert.ok(result.progress < 100);
    answers[id] = value;
    result = analyzeVoucherPrompt(prompt, answers);
    assert.equal(result.draft.benefitValue, '20');
  }
  assert.equal(result.complete, true);
  assert.equal(result.draft.code, 'LEVE20');
  assert.equal(result.draft.type, 'indefinido');
});

test('exige clareza para descontos ambíguos, datas inválidas e benefícios não suportados', () => {
  const bad = analyzeVoucherPrompt('Nome: Ambíguo. Automático: 20% ou 30% de desconto na entrada. ' + noRestrictions);
  assert.equal(bad.question.id, 'benefitValue');
  assert.equal(bad.draft.benefitValue, undefined);
  const dated = analyzeVoucherPrompt('Nome: Data. Entrada VIP automática para todos em 30/02/2027 sem horário e sem limite total.');
  assert.equal(dated.question.id, 'schedule');
  const open = analyzeVoucherPrompt('Nome: Data. Entrada VIP automática para todos a partir de 10/02/2027 sem horário e sem limite total.');
  assert.equal(open.question.id, 'schedule');
  const pairing = analyzeVoucherPrompt('Nome: Dupla. Entrada em dupla automática, 0% para o titular, 100% para acompanhante, 4 minutos. ' + noRestrictions);
  assert.equal(pairing.question.id, 'triggerMode');
  assert.deepEqual(pairing.question.options.map((x) => x.value), ['CODE']);
  assert.equal(pairing.draft.rules.groupSize, '2');
});

test('não promete controle por cliente que o backend não persiste', () => {
  const result = analyzeVoucherPrompt('Nome: Cupom. Entrada VIP automática para todos, sem data, sem horário, sem limite total, 1 uso por cliente.');
  assert.equal(result.question.id, 'maxUsesPerClient');
  assert.equal(result.draft.rules.maxUsesPerClient, undefined);
});

test('usa apenas produtos identificados no catálogo e requer quantidade explícita', () => {
  const menu = [{ id: 'coca', name: 'Coca-Cola' }, { id: 'zero', name: 'Coca-Cola Zero' }];
  const prompt = 'Nome: Brinde. Voucher automático: grátis 2 Coca-Cola Zero. ' + noRestrictions;
  const result = analyzeVoucherPrompt(prompt, {}, menu);
  assert.equal(result.complete, true);
  assert.deepEqual(result.draft.freeItems, [{ productId: 'zero', name: 'Coca-Cola Zero', qty: 2 }]);
  const unrecognized = analyzeVoucherPrompt(prompt, {}, []);
  assert.equal(unrecognized.question.id, 'freeItems');
  assert.equal(analyzeVoucherPrompt(prompt.replace('2 Coca-Cola', 'Coca-Cola'), {}, menu).question.id, 'freeItems');
});

test('interpreta um grupo de três pessoas e o desconto dos demais', () => {
  const result = analyzeVoucherPrompt('Nome: Trio QA. Entrada em grupo de 3 pessoas com código TRIOQA, 25% na primeira pessoa e 50% para as demais pessoas. ' + noRestrictions);
  assert.equal(result.question, null);
  assert.equal(result.draft.rules.groupSize, '3');
  assert.equal(result.draft.rules.primaryDiscountPercent, '25');
  assert.equal(result.draft.rules.companionDiscountPercent, '50');
});
