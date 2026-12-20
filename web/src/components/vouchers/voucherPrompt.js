const norm = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const options = (values) => values.map(([value, label]) => ({ value, label }));
const MONEY = '(\\d+(?:\\.\\d{3})+,\\d{1,2}|\\d+(?:[.,]\\d{1,2})|\\d+(?:\\.\\d{3})*)';
const CATEGORIES = ['Drinks', 'Doses', 'Cervejas', 'Refrigerantes', 'Sucos', 'Vinhos', 'Porções', 'Lanches', 'Pratos Prontos', 'Sobremesas', 'Fichas Extras', 'Acompanhamentos', 'Kits', 'Toalhas', 'Quartos', 'Massagens'];
const DAYS = [['SEG', 'segunda'], ['TER', 'terca'], ['QUA', 'quarta'], ['QUI', 'quinta'], ['SEX', 'sexta'], ['SAB', 'sabado'], ['DOM', 'domingo']];
const BENEFITS = options([['vip', 'Isenção total'], ['percent', 'Desconto em %'], ['fixed', 'Desconto em reais'], ['fixed_price', 'Preço promocional'], ['free_item', 'Itens grátis'], ['companion_entry', 'Entrada em dupla ou grupo'], ['buy_x_get_y', 'Compre X, leve Y']]);
const TARGETS = options([['ENTRY', 'Entrada'], ['LOCKER', 'Armário'], ['CONSUMPTION', 'Consumo'], ['TOTAL', 'Conta total']]);

export const VOUCHER_PROMPT_PRESETS = [
  { id: 'birthday_vip', label: 'Aniversariante VIP', prompt: 'Nome: Aniversariante VIP. Promoção automática de entrada grátis no dia exato do aniversário. Sem data e sem horário específico, sem limite total e sem limite por cliente.' },
  { id: 'young_vip', label: 'VIP por Idade (Quinta)', prompt: 'Nome: Quinta Jovem VIP. Promoção automática de entrada VIP às quintas-feiras para clientes de 18 a 25 anos. Sem horário específico, sem limite total e sem limite por cliente.' },
  { id: 'signup_welcome', label: 'Boas-Vindas (Cadastro)', prompt: 'Nome: Boas-Vindas Novos Cadastros. Promoção automática de 50% de desconto na entrada para clientes cadastrados de 01/01/2027 a 31/01/2027. Sem data de uso e sem horário específico. Sem limite total, uma vez por cliente.' },
  { id: 'companion', label: 'Entrada em Dupla (2ª Grátis)', prompt: 'Nome: Promoção Dupla. Entrada em dupla com código DUPLA, 0% para a primeira pessoa, 100% para a segunda pessoa, check-in seguido das duas pessoas no mesmo caixa. Para todos os clientes, sem data, sem horário específico, sem limite total e sem limite por cliente.' },
  { id: 'double_friday', label: 'Rodada Dupla de Sexta', prompt: 'Nome: Rodada Dupla de Sexta. Promoção automática no consumo: compre 1, leve 2 do mesmo produto nas categorias Drinks e Cervejas, todas as sextas das 20h às 23h. Para todos os clientes, sem limite total e sem limite por cliente.' }
];

function dateValue(value) {
  const raw = value?.trim();
  if (!raw) return '';
  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = match ? [match[3], match[2].padStart(2, '0'), match[1].padStart(2, '0')].join('-') : raw;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const date = new Date(iso + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : '';
}

function clockValue(value) {
  const match = norm(value).match(/^(\d{1,2})(?::|h)(\d{2})?$/);
  if (!match || +match[1] > 23 || +(match[2] || 0) > 59) return '';
  return match[1].padStart(2, '0') + ':' + (match[2] || '00');
}

function moneyValue(value) {
  if (!value) return '';
  const cleaned = value.includes(',') ? value.replace(/\./g, '').replace(',', '.') : /^\d+\.\d{3}$/.test(value) ? value.replace('.', '') : value;
  return /^\d+(\.\d{1,2})?$/.test(cleaned) && +cleaned > 0 ? String(+cleaned) : '';
}

function integer(value, min = 1, max = Number.MAX_SAFE_INTEGER) {
  return /^\d+$/.test(value ?? '') && Number(value) >= min && Number(value) <= max ? String(+value) : '';
}

function percentage(value, min = 1) {
  const cleaned = norm(value).replace(/\s*%\s*$/, '').replace(',', '.');
  return /^\d+(?:\.\d{1,2})?$/.test(cleaned) && +cleaned >= min && +cleaned <= 100 ? cleaned : '';
}

function findDays(value) {
  return DAYS.filter(([id, day]) => new RegExp('\\b(?:' + norm(id) + '|' + day + ')(?:s|-feiras?)?\\b').test(value)).map(([id]) => id);
}

const DATE = /(?<!\d)(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})(?!\d)/g;
const TIME = /(?<!\d)(\d{1,2}(?:h[0-9]{0,2}|:[0-9]{2}))(?![\da-z])/g;
const allMatches = (value, re, convert) => [...value.matchAll(re)].map((match) => convert(match[1])).filter(Boolean);
const unlimited = (value) => /^(?:sem limite|ilimitad[oa]|nenhum|nao|unlimited)$/.test(value);
const always = (value) => /^(?:sem data|sempre|indefinido|sem validade|nao)$/.test(value);
const allHours = (value) => /^(?:sem horario|dia todo|sem horario especifico|nao)$/.test(value);
const words = (text, expression) => new RegExp('(?:^|[^a-z0-9])(?:' + expression + ')(?:$|[^a-z0-9])').test(text);
const literal = (value) => norm(value).replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&');

function catalogMatches(text, menuItems) {
  return menuItems.filter((item) => item?.id && item?.name && !item.isDraft && item.isActive !== false && words(text, literal(item.name)));
}

function catalogEntries(text, menuItems, defaultQty) {
  const matches = catalogMatches(text, menuItems);
  const longest = matches.filter((item) => !matches.some((other) => other !== item && norm(other.name).length > norm(item.name).length && words(norm(other.name), literal(item.name))));
  const unique = longest.filter((item) => longest.filter((other) => norm(other.name) === norm(item.name)).length === 1);
  return unique.map((item) => ({
    productId: item.id,
    name: item.name,
    qty: Number(text.match(new RegExp('(?:^|[^a-z0-9])(\\d+)\\s*(?:x\\s*)?(?:unidades?\\s+(?:de\\s+)?)?' + literal(item.name) + '(?:$|[^a-z0-9])'))?.[1] || defaultQty || 0)
  })).filter(({ qty }) => Number.isSafeInteger(qty) && qty > 0);
}

function extractBenefit(value) {
  if (/\b(?:em dupla|entrada dupla|em grupo|acompanhantes?|entrada (?:para|de) \d+ pessoas)\b/.test(value)) return 'companion_entry';
  if (/\b(?:rodada dupla|compre\s+\d+|leve\s+\d+)\b/.test(value)) return 'buy_x_get_y';
  if (/\b(?:preco fixo|preco promocional|por apenas|por\s+r\$)\b/.test(value) || /\bpor\s+r\$\s*\d/.test(value)) return 'fixed_price';
  if (/\d\s*%|\bpor cento\b/.test(value)) return 'percent';
  if (new RegExp('(?:desconto|abatimento)\\s+(?:de\\s+)?r\\$|r\\$\\s*' + MONEY + '\\s*(?:de desconto|de abatimento)').test(value)) return 'fixed';
  if (/\b(?:isencao total|vip|entrada gratis|armario gratis|entrada gratuita|armario gratuito|conta gratis)\b/.test(value)) return 'vip';
  if (/\b(?:gratis|gratuit[oa]s?|brinde)\b/.test(value)) return 'free_item';
  return '';
}

function extractTarget(value) {
  const fits = [];
  if (/\b(?:entrada|portaria|ingresso)\b/.test(value)) fits.push('ENTRY');
  if (/\b(?:armario|locker)\b/.test(value)) fits.push('LOCKER');
  if (/\b(?:consumo|bar|pdv)\b/.test(value)) fits.push('CONSUMPTION');
  if (/\b(?:conta total|total da conta|conta inteira|valor total|toda a conta)\b/.test(value)) fits.push('TOTAL');
  return fits.length === 1 ? fits[0] : '';
}

function extractCriteria(value) {
  const out = [];
  if (/\b(?:todos os clientes|qualquer cliente|sem criterio|publico geral|para todos|sem restricao de cadastro)\b/.test(value)) out.push('NONE');
  if (/\baniversari(?:ante|antes|o)\b/.test(value)) out.push('BIRTHDAY');
  if (/\b(?:anos|idade|faixa etaria)\b/.test(value)) out.push('AGE_RANGE');
  if (/\b(?:cadastrad[oa]s? de|novos cadastros|cadastr(?:o|ados) no periodo|criaram (?:a )?conta|periodo de cadastro|cadastrad[oa]s? entre)\b/.test(value)) out.push('SIGNUP_PERIOD');
  return out.length === 1 ? out[0] : '';
}

function extractTrigger(value) {
  const automatic = /\b(?:automatic[ao]s?|automaticamente|autoaplicavel|sem codigo)\b/.test(value);
  const manual = /\bmanual\b|\b(?:com|usar|use|mediante) (?:o )?codigo\b/.test(value);
  if (automatic === manual) return '';
  return automatic ? 'AUTOMATIC' : 'CODE';
}

export function analyzeVoucherPrompt(prompt, answers = {}, menuItems = []) {
  const source = String(prompt ?? '').trim();
  const sourceName = source.match(/(?:^|[.;\n]\s*)nome\s*:\s*([^;\n]+?)(?=\.\s|[;\n]|$)/i)?.[1]?.trim();
  const body = sourceName ? source.replace(/(?:^|[.;\n]\s*)nome\s*:\s*([^;\n]+?)(?=\.\s|[;\n]|$)/i, '') : source;
  const text = norm(body);
  const entitled = text.match(/\b(?:cadastrad[oa]s? (?:de|entre)|cadastro(?:s)? (?:de|entre)|criaram (?:a )?conta (?:de|entre))\s+[^.;,]+/)?.[0] || '';
  const validityText = entitled ? text.replace(entitled, '') : text;
  const draft = { freeItems: [], rules: { targetCategories: [] } };
  const { rules } = draft;
  const checks = [];
  const answer = (id) => String(answers[id] ?? '').trim();
  const take = (id, label, placeholder, value, choices) => {
    checks.push({ done: value !== undefined && value !== null, question: { id, label, placeholder, ...(choices ? { options: choices } : {}) } });
    return value;
  };
  const set = (target, key, value) => {
    if (value !== undefined && value !== null) target[key] = value;
  };
  const choice = (id, values) => values.find(({ value }) => value === answer(id))?.value;

  set(draft, 'name', take('name', 'Qual é o nome do voucher?', 'Ex.: Quinta VIP', answer('name') || sourceName || undefined));
  const benefit = take('benefitType', 'Qual é o benefício?', 'Escolha o tipo de benefício', choice('benefitType', BENEFITS) || extractBenefit(text) || undefined, BENEFITS);
  set(draft, 'benefitType', benefit);
  let trigger = choice('triggerMode', options([['CODE', 'Por código'], ['AUTOMATIC', 'Automático']])) || extractTrigger(text);
  const codeInText = body.match(/\bc[oó]digo\s+(?!resgat[aá]vel\b|manual\b|de\b|para\b)([a-z0-9][a-z0-9_-]{0,39})(?=\s|[.,;!?]|$)/i)?.[1];
  if (!trigger && !/\b(?:automatic[ao]s?|sem codigo)\b/.test(text) && codeInText) trigger = 'CODE';
  if (trigger === 'AUTOMATIC' && benefit === 'companion_entry') trigger = '';
  const triggerOptions = benefit === 'companion_entry' ? options([['CODE', 'Por código']]) : options([['CODE', 'Por código'], ['AUTOMATIC', 'Automático']]);
  set(draft, 'triggerMode', take('triggerMode', benefit === 'companion_entry' ? 'Entrada em dupla ou grupo exige resgate por código. Como deseja continuar?' : 'O voucher é automático ou exige um código?', 'Escolha como ativar', trigger || undefined, triggerOptions));
  if (trigger === 'CODE') {
    const code = answer('code') || codeInText;
    set(draft, 'code', take('code', 'Qual código será usado no resgate?', 'Ex.: QUINTAVIP', code && /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(code) ? code.toUpperCase() : undefined));
  } else if (trigger === 'AUTOMATIC') {
    draft.code = '';
  }

  const constrainedTarget = benefit === 'companion_entry' ? 'ENTRY' : ['buy_x_get_y', 'free_item'].includes(benefit) ? 'CONSUMPTION' : '';
  const target = choice('appliesTo', TARGETS) || extractTarget(text);
  const conflictsWithTarget = constrainedTarget && target && constrainedTarget !== target;
  set(draft, 'appliesTo', take('appliesTo', conflictsWithTarget ? 'Este benefício só está disponível para ' + (constrainedTarget === 'ENTRY' ? 'entrada' : 'consumo') + '. Onde aplicar?' : 'Onde o benefício deve ser aplicado?', 'Escolha onde aplicar', conflictsWithTarget ? undefined : constrainedTarget || target || undefined, constrainedTarget ? TARGETS.filter(({ value }) => value === constrainedTarget) : TARGETS));

  if (['percent', 'fixed', 'fixed_price'].includes(benefit)) {
    const percentages = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:%|por cento\b)/g)];
    const amounts = [...text.matchAll(new RegExp('r\\$\\s*' + MONEY + '(?![\\d.,])', 'g'))];
    const candidate = benefit === 'percent' ? (percentages.length === 1 ? percentages[0][1] : '') : (amounts.length === 1 ? amounts[0][1] : '');
    const rawValue = answer('benefitValue') || candidate;
    const value = benefit === 'percent' ? percentage(rawValue) : moneyValue(rawValue.replace(/^r\$\s*/i, ''));
    set(draft, 'benefitValue', take('benefitValue', benefit === 'percent' ? 'Qual é o percentual de desconto?' : benefit === 'fixed' ? 'Qual é o valor do desconto em reais?' : 'Qual é o preço promocional em reais?', benefit === 'percent' ? 'Ex.: 20' : 'Ex.: 25,00', value || undefined));
  } else if (benefit) {
    draft.benefitValue = '';
  }

  if (benefit === 'companion_entry') {
    const percentOf = (pattern) => {
      const before = text.match(new RegExp('(\\d+(?:[.,]\\d+)?)\\s*%\\s*(?:de desconto\\s+)?(?:para|na|no)\\s*(?:as? |os? )?(?:' + pattern + ')'))?.[1];
      const after = text.match(new RegExp('(?:' + pattern + ')[^,;.!]{0,20}?(\\d+(?:[.,]\\d+)?)\\s*%'))?.[1];
      return before || after;
    };
    const first = percentOf('primeir[oa](?: pessoa| cliente)?|titular|1[ºªo]') ?? (/\b(?:primeir[oa](?: pessoa| cliente)?|titular) (?:paga (?:normal|inteiro)|sem desconto)\b/.test(text) ? '0' : '');
    const second = percentOf('segund[oa](?: pessoa| cliente)?|acompanhantes?|demais pessoas|outras pessoas|2[ªºo]') ?? (/\b(?:segund[oa](?: pessoa| cliente)?|acompanhantes?|demais pessoas|outras pessoas) (?:entram? )?(?:gratis|gratuit[oa]|nao paga)\b/.test(text) ? '100' : '');
    set(rules, 'primaryDiscountPercent', take('primaryDiscountPercent', 'Qual desconto vale para a primeira pessoa?', 'De 0 a 100%', percentage(answer('primaryDiscountPercent') || first, 0) || undefined));
    set(rules, 'companionDiscountPercent', take('companionDiscountPercent', 'Qual desconto vale para as demais pessoas?', 'De 0 a 100%', percentage(answer('companionDiscountPercent') || second, 0) || undefined));
    const explicitSize = text.match(/\b(\d+)\s+pessoas\b/)?.[1] || (/\bem grupo\b/.test(text) ? '' : '2');
    const size = integer(answer('groupSize') || explicitSize, 2);
    set(rules, 'groupSize', take('groupSize', 'Quantas pessoas entram juntas no grupo?', 'De 2 a 8 pessoas', size && Number(size) <= 8 ? size : undefined));
  }

  if (benefit === 'free_item') {
    const chosenItems = answer('freeItems') || text;
    const items = catalogEntries(norm(chosenItems), menuItems);
    set(draft, 'freeItems', take('freeItems', 'Quais itens do cardápio serão oferecidos? Informe a quantidade de cada um.', 'Ex.: 1 Coca-Cola, 2 Águas', items.length ? items : undefined));
  }

  if (benefit === 'buy_x_get_y') {
    const sameProductOnly = !/\b(?:produto diferente|ganhe [^.,;]*diferente|outro produto|combo|misture produtos)\b/.test(text) || answer('sameProduct') === 'yes';
    take('sameProduct', 'A rodada dupla só funciona com unidades do mesmo produto. Deseja usar essa regra?', '', sameProductOnly ? true : undefined, options([['yes', 'Sim, é o mesmo produto']]));
    const buy = integer(answer('buyQty') || text.match(/\bcompre\s+(\d+)\b/)?.[1]);
    const getTotal = integer(text.match(/\bleve\s+(\d+)\b/)?.[1]);
    const free = integer(answer('getQty') || text.match(/\bganhe\s+(?:mais\s+)?(\d+)\b/)?.[1] || (buy && getTotal ? String(+getTotal - +buy) : ''));
    set(rules, 'buyQty', take('buyQty', 'Quantas unidades o cliente deve comprar?', 'Ex.: 1', buy || undefined));
    set(rules, 'getQty', take('getQty', 'Quantas unidades extras do mesmo produto ele ganha?', 'Ex.: 1', free || undefined));
    const scopeText = norm(answer('targetScope')) || text;
    const categories = CATEGORIES.filter((category) => words(scopeText, literal(category)));
    const products = catalogEntries(scopeText, menuItems, 1);
    const scope = /\b(?:todo o cardapio|tudo do cardapio|todos os produtos)\b/.test(scopeText) ? 'ALL' : categories.length && !products.length ? 'CATEGORIES' : products.length && !categories.length ? 'PRODUCTS' : '';
    set(rules, 'targetScope', take('targetScope', 'Em quais categorias ou produtos do cardápio a promoção vale?', 'Ex.: Drinks e Cervejas, ou Todo o cardápio', scope || undefined));
    if (scope === 'CATEGORIES') rules.targetCategories = categories;
    if (scope === 'PRODUCTS') draft.freeItems = products;
  }

  const criteriaOptions = options([['NONE', 'Qualquer cliente'], ['BIRTHDAY', 'Aniversariante'], ['AGE_RANGE', 'Faixa etária'], ['SIGNUP_PERIOD', 'Período de cadastro']]);
  const criterion = choice('clientCriteriaType', criteriaOptions) || extractCriteria(text);
  set(rules, 'clientCriteriaType', take('clientCriteriaType', 'Quem pode usar esse voucher?', 'Escolha o público', criterion || undefined, criteriaOptions));
  if (criterion === 'BIRTHDAY') {
    const windows = options([['DAY', 'Dia exato'], ['WEEK', 'Semana'], ['MONTH', 'Mês']]);
    const window = choice('birthdayWindow', windows) || (/\bmes (?:inteiro )?do aniversario\b/.test(text) ? 'MONTH' : /\bsemana (?:inteira )?do aniversario\b/.test(text) ? 'WEEK' : /\bdia (?:exato )?do aniversario\b/.test(text) ? 'DAY' : '');
    set(rules, 'birthdayWindow', take('birthdayWindow', 'A regra vale no dia, na semana ou no mês do aniversário?', 'Escolha o período', window || undefined, windows));
  }
  if (criterion === 'AGE_RANGE') {
    const ages = text.match(/\b(\d+)\s*(?:a|ate|e|-)\s*(\d+)\s+anos\b/);
    const minAge = integer(answer('minAge') || ages?.[1], 0, 120);
    const maxAge = integer(answer('maxAge') || ages?.[2], 0, 120);
    set(rules, 'minAge', take('minAge', 'Qual é a idade mínima?', 'Ex.: 18', minAge || undefined));
    set(rules, 'maxAge', take('maxAge', 'Qual é a idade máxima?', 'Ex.: 25', maxAge && minAge && +maxAge >= +minAge ? maxAge : undefined));
  }
  if (criterion === 'SIGNUP_PERIOD') {
    const signup = allMatches(entitled, DATE, dateValue);
    const start = dateValue(answer('signupStartDate')) || signup[0];
    const end = dateValue(answer('signupEndDate')) || signup[1];
    set(rules, 'signupStartDate', take('signupStartDate', 'Qual é a data inicial dos cadastros elegíveis?', 'DD/MM/AAAA', start));
    set(rules, 'signupEndDate', take('signupEndDate', 'Qual é a data final dos cadastros elegíveis?', 'DD/MM/AAAA', start && end && end >= start ? end : undefined));
  }

  const scheduleText = norm(answer('schedule')) || validityText;
  const days = findDays(scheduleText.replace(/\bsegund[oa]s? (?:pessoa|cliente|entrada)\b/g, ''));
  const openRange = /\b(?:ate|a partir de|desde)\s+(?:\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})/.test(scheduleText);
  const dates = allMatches(scheduleText, DATE, dateValue);
  const generalDates = always(scheduleText) || /\b(?:sem data(?: de uso| especifica)?|sem validade|sempre valid[oa]|qualquer dia)\b/.test(scheduleText);
  const individual = /\b(?:um unico resgate|uso unico total|um resgate total)\b/.test(scheduleText);
  const validDateSyntax = [...scheduleText.matchAll(DATE)].length === dates.length;
  const schedule = !validDateSyntax || (days.length && dates.length) || (dates.length === 1 && openRange) || (dates[1] && dates[1] < dates[0]) || dates.length > 2 ? '' : (days.length ? 'semanal' : dates.length === 2 ? 'periodo' : dates.length === 1 ? 'pontual' : individual ? 'individual' : generalDates ? 'indefinido' : '');
  set(draft, 'type', take('schedule', 'Em quais datas ou dias o voucher vale?', 'Ex.: sextas-feiras, 20/01/2027 ou Sem data', schedule || undefined));
  if (schedule) {
    draft.weekDays = schedule === 'semanal' ? days : [];
    draft.dateStart = dates[0] || '';
    draft.dateEnd = dates[schedule === 'pontual' ? 0 : 1] || '';
  }

  const hoursText = norm(answer('hours')) || text;
  const hours = allMatches(hoursText, TIME, clockValue);
  const unrestrictedHours = allHours(hoursText) || /\b(?:sem horario(?: especifico)?|o dia todo|qualquer horario)\b/.test(hoursText);
  const blockedHours = hours.length > 0 && (hours.length !== 2 || hours[0] === hours[1] || [...hoursText.matchAll(TIME)].length !== hours.length || unrestrictedHours);
  if (take('hours', blockedHours ? 'Informe a janela de uso completa, ou use Sem horário.' : 'Existe uma janela de horário?', 'Ex.: 20h às 23h ou Sem horário', !blockedHours && (hours.length === 2 || unrestrictedHours) ? true : undefined)) {
    draft.timeStart = hours[0] || '';
    draft.timeEnd = hours[1] || '';
  }

  const totalText = norm(answer('usageLimit'));
  const totalUnbounded = unlimited(totalText) || (!totalText && /\b(?:sem limite total|sem limite de resgates|resgates ilimitados)(?: de usos)?\b|\bsem limite(?=[.;,]|$)/.test(text));
  const limit = integer(totalText || text.match(/\b(?:limite total(?: de)?|limite de|ate)\s+(\d+)\s*(?:usos?|resgates?|cupons?)\b/)?.[1] || text.match(/\blimite total(?: de)?\s+(\d+)\b/)?.[1]);
  set(draft, 'usageLimit', take('usageLimit', 'Qual é o limite total de resgates?', 'Ex.: 50 ou Sem limite', totalUnbounded ? '' : schedule === 'individual' ? '1' : limit || undefined));

  const perText = norm(answer('maxUsesPerClient'));
  const perUnbounded = unlimited(perText) || (!perText && /\b(?:sem limite por cliente|sem limite individual|usos ilimitados por cliente)\b|\bsem limite(?=[.;,]|$)/.test(text));
  const perLimit = integer(perText || text.match(/\b(\d+)\s*(?:vezes?|usos?|resgates?)\s+por cliente\b/)?.[1] || (/\b(?:uma vez|um uso|um resgate|uso unico) por cliente\b/.test(text) ? '1' : ''));
  set(rules, 'maxUsesPerClient', take('maxUsesPerClient', criterion === 'NONE' && perLimit ? 'Sem critério de cadastro, o sistema não controla resgates por cliente. Use Sem limite ou edite o público no prompt.' : 'Quantos resgates cada cliente pode fazer?', 'Ex.: 1 ou Sem limite', perUnbounded || (criterion === 'NONE' && !perLimit) ? '' : criterion === 'NONE' ? undefined : perLimit || undefined));
  if (/\b(?:nao acumulavel|sem acumular)\b/.test(text)) rules.stackable = false;
  else if (/\b(?:acumulavel|pode acumular)\b/.test(text)) rules.stackable = true;

  const unsupported = /\b(?:exceto|com excecao|menos nos? feriados?|apenas feriados?|dias uteis|primeira visita|na primeira visita|por endereco|por cartao|por forma de pagamento|por cpf)\b/.test(text);
  take('unsupported', 'O formulário não aplica essa restrição automaticamente. Remova a restrição do prompt ou confirme que o controle será manual.', '', !unsupported || answer('unsupported') === 'manual' ? true : undefined, options([['manual', 'Vou conferir essa restrição manualmente']]));
  const notes = body.match(/\b(?:observa[cç][aã]o|descri[cç][aã]o)\s*:\s*(.+)$/i)?.[1]?.trim() || '';
  if (unsupported && answer('unsupported') === 'manual') draft.description = source.slice(0, 500);
  else if (notes) draft.description = notes.slice(0, 500);

  const question = checks.find(({ done }) => !done)?.question || null;
  const progress = question ? Math.min(99, Math.floor(checks.filter(({ done }) => done).length * 100 / checks.length)) : 100;
  return { draft, question, progress, complete: !question };
}
