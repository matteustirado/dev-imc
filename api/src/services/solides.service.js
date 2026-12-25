import { timingSafeEqual } from 'node:crypto';
import { matchOfficialIdentities } from './solidesDpIdentity.js';
import { projectGestaoInsights } from './solidesInsights.js';
import { projectPeopleRecords,evaluationDates } from './solidesPeopleRecords.js';

const GESTAO_BASE = 'https://app.solides.com/pt-BR/api/v1/';
const DP_BASE = 'https://employer.tangerino.com.br/';
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

export class SolidesError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const tidy = (value, limit = 160) => typeof value === 'string'
  ? value.trim().slice(0, limit) || null : null;
const normalizeUnit = value => tidy(value)?.normalize('NFC').toLocaleLowerCase('pt-BR') || null;
const safeId = value => {
  if (Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value)) return value;
  return null;
};
const safeToken = value => typeof value === 'string' && /^[\x21-\x7e]{8,4096}$/.test(value.trim()) ? value.trim() : null;

function configFor(actor, env) {
  const unitId = tidy(env.SOLIDES_UNIT_ID);
  const inUnit = Boolean(unitId && actor?.unitId === unitId);
  const gestaoUnit = normalizeUnit(env.SOLIDES_GESTAO_UNIT_NAME);
  return {
    gestao: inUnit && gestaoUnit ? safeToken(env.SOLIDES_GESTAO_TOKEN) : null,
    dp: inUnit ? safeToken(env.SOLIDES_DP_TOKEN) : null,
    gestaoUnit
  };
}

function dpReadEnabled(config, env) {
  const cnpj = typeof env.SOLIDES_DP_COMPANY_CNPJ === 'string'
    ? env.SOLIDES_DP_COMPANY_CNPJ.replace(/\D/g, '') : '';
  return Boolean(config.dp && env.SOLIDES_DP_READ_ENABLED === 'true' && /^\d{14}$/.test(cnpj));
}
function publicConfig(token) {
  return { status: token ? 'configured' : 'unconfigured', configured: Boolean(token) };
}

export function getSolidesStatus(actor, env = process.env) {
  const config = configFor(actor, env);
  const linksEnabled = Boolean(config.gestao && env.SOLIDES_GESTAO_LINKS_ENABLED === 'true' &&
    typeof env.JWT_SECRET === 'string' && env.JWT_SECRET.length >= 32);
  const writeAvailable = linksEnabled && env.SOLIDES_GESTAO_PROFILE_WRITE_ENABLED === 'true' &&
    env.SOLIDES_GESTAO_PROFILE_WRITE_CONTRACT_CONFIRMED === 'true';
  return { gestao: { ...publicConfig(config.gestao), linksEnabled, writeAvailable },
    dp: { ...publicConfig(config.dp), readEnabled: dpReadEnabled(config, env) }, readOnly: !writeAvailable, livePunchSupported: false };
}

export function getMySolidesStatus(actor, env = process.env) {
  return { status: configFor(actor, env).dp ? 'link_required' : 'unconfigured', livePunchSupported: false };
}

export function parseSolidesPagination(query = {}) {
  function integer(value, fallback, limit) {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^[1-9]\d{0,5}$/.test(value) || Number(value) > limit) {
      throw new SolidesError(400, 'INVALID_PAGINATION', 'Paginação inválida.');
    }
    return Number(value);
  }
  if (Object.keys(query).some(key => !['page', 'pageSize'].includes(key))) {
    throw new SolidesError(400, 'INVALID_QUERY', 'Filtro não suportado nesta consulta.');
  }
  return { page: integer(query.page, 1, 10000), pageSize: integer(query.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE) };
}

const invalidResponse = () => new SolidesError(502, 'INVALID_PROVIDER_RESPONSE', 'Resposta inesperada da Sólides.');
const unconfigured = () => new SolidesError(503, 'SOLIDES_UNCONFIGURED', 'Integração não configurada para esta unidade.');

async function readBounded(response) {
  const declared = response.headers.get('content-length');
  if (declared && Number(declared) > MAX_RESPONSE_BYTES) {
    await response.body?.cancel();
    throw invalidResponse();
  }
  if (!response.body) throw invalidResponse();
  const reader = response.body.getReader();
  let bytes = 0;
  const chunks = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw invalidResponse();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, bytes).toString('utf8');
}

async function providerGet({ base, path, token, auth, params, asText = false, includeMeta = false, fetchImpl, timeoutMs, body }) {
  if (!token) throw unconfigured();
  const url = new URL(path, base);
  for (const [key, value] of Object.entries(params || {})) url.searchParams.set(key, String(value));
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: body === undefined ? 'GET' : 'POST',
      ...(body === undefined ? {} : {body:JSON.stringify(body)}),
      redirect: 'error',
      signal: timeout,
      headers: { Authorization: auth + token, Accept: asText ? 'text/plain, application/json' : 'application/json', ...(body === undefined ? {} : {'Content-Type':'application/json'}) }
    });
    if (!response.ok) {
      await response.body?.cancel();
      if ([401, 403].includes(response.status)) {
        throw new SolidesError(502, 'PROVIDER_AUTH_FAILED', 'A Sólides recusou a credencial configurada.');
      }
      if (response.status === 429) {
        throw new SolidesError(503, 'PROVIDER_RATE_LIMITED', 'Limite de consultas da Sólides atingido. Tente novamente depois.');
      }
      throw new SolidesError(502, 'PROVIDER_UNAVAILABLE', 'Não foi possível consultar a Sólides.');
    }
    const raw = await readBounded(response);
    if (asText) {
      if (!raw.trim() || !/^(text\/plain|application\/json)(;|$)/i.test(response.headers.get('content-type') || '')) {
        throw invalidResponse();
      }
      return raw;
    }
    if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:;|$)/i.test(response.headers.get('content-type') || '')) {
      throw invalidResponse();
    }
    try {
      const data = JSON.parse(raw);
      return includeMeta ? { data, etag: response.headers.get('etag') || null } : data;
    } catch {
      throw invalidResponse();
    }
  } catch (error) {
    if (error instanceof SolidesError) throw error;
    if (timeout.aborted) throw new SolidesError(504, 'PROVIDER_TIMEOUT', 'A Sólides demorou para responder.');
    throw new SolidesError(502, 'PROVIDER_UNAVAILABLE', 'Não foi possível consultar a Sólides.');
  }
}

function mapCollaborator(row, unit) {
  if (!row || typeof row !== 'object') return null;
  if (normalizeUnit(row.unity?.name) !== unit) return null;
  const externalId = safeId(row.id);
  if (!externalId) return null;
  return {
    externalId,
    name: tidy(row.name),
    active: typeof row.active === 'boolean' ? row.active : null,
    registration: tidy(row.registration, 80),
    department: tidy(row.departament?.name),
    departmentId: safeId(row.departament?.id),
    position: tidy(row.position?.name),
    positionId: safeId(row.position?.id),
    unit: tidy(row.unity?.name),
    manager: tidy(row.senior?.name)
  };
}

const dpCatalogs = Object.freeze({
  'job-roles': ['job-role/find-all', row => ({ name: tidy(row.description) })],
  workplaces: ['workplace/find-all', row => ({ name: tidy(row.name) })],
  'work-schedules': ['work-schedule', row => ({ name: tidy(row.name), standard: typeof row.standard === 'boolean' ? row.standard : null })],
  'adjustment-reasons': ['adjustment-reason/find-all', row => ({
    name: tidy(row.description),
    allowance: typeof row.allowance === 'boolean' ? row.allowance : null,
    fullDay: typeof row.fullDay === 'boolean' ? row.fullDay : null,
    countAsMissing: typeof row.countAsMissing === 'boolean' ? row.countAsMissing : null
  })]
});

export function createSolidesReader({ env = process.env, fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  const getGestao = (actor, path, params) => providerGet({
    base: GESTAO_BASE, path, token: configFor(actor, env).gestao, auth: 'Token token=', params, fetchImpl, timeoutMs
  });
  const getDP = (actor, path, params, asText) => providerGet({
    base: DP_BASE, path, token: configFor(actor, env).dp, auth: 'Basic ', params, asText, fetchImpl, timeoutMs
  });

  async function scopedDpEmployee(actor,externalId,companyExternalId,managed=false){
      const allowed=managed?['ADMIN','DEVELOPER'].includes(actor?.role)&&actor.effectiveRole===actor.role:['NONE','CONSUMPTION','ATTENDANT','BARMAN','RECEPTION','SUPERVISOR','MARKETING','PROCUREMENT','DJ','ADMIN'].includes(actor?.role)&&!['DEVELOPER','SYSTEM','CLIENT'].includes(actor.effectiveRole);
      if(!actor?.id||!actor.unitId||!allowed)throw new SolidesError(403,'DP_PERSONAL_DENIED','Acesso negado.');
      if(!dpReadEnabled(configFor(actor,env),env)||safeId(externalId)!==externalId||safeId(companyExternalId)!==companyExternalId)throw unconfigured();
      const cnpj=env.SOLIDES_DP_COMPANY_CNPJ.replace(/\D/g,'');
      const companies=await getDP(actor,'companies/cnpj',{cnpj});
      const matches=Array.isArray(companies)?companies.filter(row=>typeof row?.cnpj==='string'&&row.cnpj.replace(/\D/g,'')===cnpj):[];
      if(matches.length!==1||safeId(matches[0].id)!==companyExternalId)throw invalidResponse();
      const employee=await getDP(actor,'employee/find',{tangerinoId:externalId});
      if(safeId(employee?.id)!==externalId||safeId(employee?.company?.id)!==companyExternalId||employee?.fired!==false)throw new SolidesError(404,'DP_EMPLOYEE_UNVERIFIED','Vínculo com a Sólides necessita revisão.');
    return employee;
  }

  async function readDpAdjustments(actor,externalId,companyExternalId,period,managed=false){
      await scopedDpEmployee(actor,externalId,companyExternalId,managed);
      const records=await getDP(actor,'v2/adjustments/employees/'+externalId,{startDate:period.startMs,endDate:period.endMs});
      if(!Array.isArray(records)||records.length>500)throw invalidResponse();
      const seen=new Set();
      const dateOnly=value=>{
        if(typeof value!=='string')throw invalidResponse();
        let date=value.match(/^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:?\d{2})?)?$/)?.[1];
        if(!date){
          const m=value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?: \d{2}:\d{2}(?::\d{2})?)?$/);
          if(m)date=m[3]+'-'+m[2]+'-'+m[1];
        }
        if(!date)throw invalidResponse();
        const parsed=Date.parse(date+'T00:00:00Z');
        if(!Number.isFinite(parsed)||new Date(parsed).toISOString().slice(0,10)!==date)throw invalidResponse();
        return date;
      };
      const items=records.map(row=>{
        const id=safeId(row?.id),from=dateOnly(row?.startDate),to=dateOnly(row?.endDate),reason=tidy(row?.reason,160);
        if(!id||seen.has(id)||!reason||!['APROVADO','PENDENTE','REPROVADO'].includes(row?.status)||typeof row?.allDay!=='boolean'||from>to||from>period.to||to<period.from)throw invalidResponse();
        for(const identity of [row.employeeId,row.employee?.id,row.employeeDTO?.id])if(identity!=null&&safeId(identity)!==externalId)throw invalidResponse();
        seen.add(id);
        return {id,reason,status:row.status,from,to,allDay:row.allDay};
      });
      return {items:items.sort((a,b)=>b.from.localeCompare(a.from)),validation:'partial'};
  }

  async function readDpHistory(actor,externalId,companyExternalId,period,managed=false){
      await scopedDpEmployee(actor,externalId,companyExternalId,managed);
      const items=[],seen=new Set();
      const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
      function timestamp(value){
        if(value==null)return null;
        if(typeof value==='number'){
          if(!Number.isSafeInteger(value)||value<Date.UTC(2020,0,1)||value>Date.UTC(2100,0,1))throw invalidResponse();
          return new Date(value).toISOString();
        }
        if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:?\d{2})$/.test(value)||!Number.isFinite(Date.parse(value)))throw invalidResponse();
        return new Date(value).toISOString();
      }
      let total=null;
      for(let page=0;page<6;page++){
        const result=await providerGet({base:'https://apis.tangerino.com.br/punch/',path:'',token:configFor(actor,env).dp,auth:'Basic ',params:{employeeId:externalId,startDateInMillis:period.startMs,endDateInMillis:period.endMs,page,size:100,showSecurityCode:false},fetchImpl,timeoutMs});
        if(!result||!Array.isArray(result.content)||result.content.length>100||result.number!==page||result.numberOfElements!==result.content.length||typeof result.last!=='boolean'||!Number.isSafeInteger(result.totalElements)||result.totalElements<0||result.totalElements>500||(total!==null&&total!==result.totalElements))throw invalidResponse();
        total=result.totalElements;
        for(const row of result.content){
          const id=safeId(row?.id),identities=[row?.employeeId,row?.employee?.id].filter(x=>x!=null);
          if(!id||seen.has(id)||!identities.length||identities.some(x=>safeId(x)!==externalId)||!['APPROVED','PENDING','REPROVED'].includes(row.status))throw invalidResponse();
          const rawDate=typeof row.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(row.date)?row.date:null;
          const dateTime=rawDate?null:timestamp(row.date);
          if(!rawDate&&!dateTime)throw invalidResponse();
          const sourceDate=rawDate||dayFormat.format(new Date(dateTime));
          const parsedDay=Date.parse(sourceDate+'T00:00:00Z');if(!Number.isFinite(parsedDay)||new Date(parsedDay).toISOString().slice(0,10)!==sourceDate)throw invalidResponse();
          if(sourceDate<period.from||sourceDate>period.to)throw invalidResponse();
          const entry=timestamp(row.dateInFull??row.dateIn),exit=timestamp(row.dateOutFull??row.dateOut);
          if(!entry&&!exit)throw invalidResponse();
          if(entry&&exit&&Date.parse(exit)<Date.parse(entry))throw invalidResponse();
          if(![entry,exit].some(x=>x&&Date.parse(x)>=period.startMs&&Date.parse(x)<=period.endMs))throw invalidResponse();
          seen.add(id);
          if(row.excluded!=null&&typeof row.excluded!=='boolean')throw invalidResponse();
          items.push({id,date:sourceDate,entry,exit,status:row.status,excluded:row.excluded??null});
        }
        if(result.last){
          if(seen.size!==total)throw invalidResponse();
          return {items:items.sort((a,b)=>b.date.localeCompare(a.date)||(b.entry||b.exit).localeCompare(a.entry||a.exit)),validation:'partial'};
        }
        if(!result.content.length||seen.size>=total)throw invalidResponse();
      }
      throw invalidResponse();
  }

  async function readDpBalance(actor,externalId,companyExternalId,period,managed=false){
      await scopedDpEmployee(actor,externalId,companyExternalId,managed);
      const employeeId=Number(externalId);
      if(!Number.isSafeInteger(employeeId))throw invalidResponse();
      const dateBR=value=>value.split('-').reverse().join('/');
      const result=await providerGet({base:DP_BASE,path:'v2/balance/summary',token:configFor(actor,env).dp,auth:'Basic ',body:{employeeId,startDate:period.startMs,endDate:period.endMs},fetchImpl,timeoutMs});
      if(result?.success!==true||!Object.hasOwn(result,'item'))throw invalidResponse();
      if(result.item===null)return {balance:null,validation:'partial'};
      const {periodBalance,totalBalance,dailyAverage}=result.item||{};
      const identities=[result.employeeId,result.item?.employeeId,periodBalance?.employeeId,totalBalance?.employeeId,dailyAverage?.employeeId].filter(x=>x!=null);
      if(identities.some(x=>safeId(x)!==externalId))throw invalidResponse();
      const dateMatches=(actual,expected)=>{
        if(actual==null)return true;
        if(actual===expected||actual===dateBR(expected))return true;
        if(typeof actual==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(actual)&&Number.isFinite(Date.parse(actual)))return actual.slice(0,10)===expected||new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(actual))===expected;
        if(typeof actual==='number'&&Number.isSafeInteger(actual)&&actual>=Date.UTC(2020,0,1)&&actual<=Date.UTC(2100,0,1))return new Date(actual).toISOString().slice(0,10)===expected||new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(actual))===expected;
        return false;
      };
      if(!Number.isSafeInteger(periodBalance?.balanceMinutes)||!Number.isSafeInteger(totalBalance?.balanceMinutes)||!dateMatches(periodBalance.startDate,period.from)||!dateMatches(periodBalance.endDate,period.to)||!dateMatches(totalBalance.endDate,period.to))throw invalidResponse();
      const optionalInt=value=>{if(value==null)return null;if(!Number.isSafeInteger(value))throw invalidResponse();return value;};
      return {balance:{periodMinutes:periodBalance.balanceMinutes,totalMinutes:totalBalance.balanceMinutes,plannedMinutes:optionalInt(periodBalance.plannedMinutes),workedMinutes:optionalInt(periodBalance.workedMinutes),averageMinutes:optionalInt(dailyAverage?.averageMinutesPerDay),workedDays:optionalInt(dailyAverage?.workedDays)},validation:'partial'};
  }

  async function dpCompany(actor) {
    if (!configFor(actor, env).dp) throw unconfigured();
    if (!actor?.id || !['ADMIN', 'DEVELOPER'].includes(actor.role) ||
        !['ADMIN', 'DEVELOPER'].includes(actor.effectiveRole || actor.role)) {
      throw new SolidesError(403, 'DP_ACCESS_DENIED', 'Acesso restrito à gestão.');
    }
    const cnpj = typeof env.SOLIDES_DP_COMPANY_CNPJ === 'string'
      ? env.SOLIDES_DP_COMPANY_CNPJ.replace(/\D/g, '') : '';
    if (!dpReadEnabled(configFor(actor, env), env)) throw unconfigured();
    const rows = await getDP(actor, 'companies/cnpj', { cnpj });
    if (!Array.isArray(rows)) throw invalidResponse();
    const matches = rows.filter(row => typeof row?.cnpj === 'string' &&
      row.cnpj.replace(/\D/g, '') === cnpj);
    const companyId = matches.length === 1 ? safeId(matches[0].id) : null;
    if (!companyId) throw invalidResponse();
    return companyId;
  }
  async function dpEmployeeSnapshot(actor) {
    const companyId = await dpCompany(actor);
      const rows = [];
      const seen = new Set();
      let total = null;
      let complete = false;
      for (let providerPage = 0; providerPage < 20; providerPage++) {
        const data = await getDP(actor, 'employee/find-all', { page: providerPage, size: 100 });
        if (!data || !Array.isArray(data.content) || data.content.length > 100 ||
            data.number !== providerPage || data.numberOfElements !== data.content.length ||
            typeof data.last !== 'boolean' || !Number.isSafeInteger(data.totalElements) ||
            data.totalElements < 0 || (total !== null && total !== data.totalElements)) throw invalidResponse();
        total = data.totalElements;
        for (const row of data.content) {
          const externalId = safeId(row?.id);
          if (!externalId || seen.has(externalId)) throw invalidResponse();
          seen.add(externalId);
          if (safeId(row.company?.id) !== companyId) continue;
          if (typeof row.fired !== 'boolean' || !tidy(row.name)) throw invalidResponse();
          rows.push(row);
        }
        if (data.last) {
          if (seen.size !== total) throw invalidResponse();
          complete = true;
          break;
        }
        if (!data.content.length || seen.size >= total) throw invalidResponse();
      }
      if (!complete) throw invalidResponse();
      return {companyId, rows};
  }

  async function dpRoleNames(actor, companyId, referenceIds) {
    const mapped = new Map(), seen = new Set();
    for (let page = 0; page < 20; page++) {
      const data = await getDP(actor, 'job-role/find-all', { page, size: 100 });
      const rows = Array.isArray(data) ? data : data?.content;
      if (!Array.isArray(rows) || rows.length > 100) throw invalidResponse();
      for (const row of rows) {
        const key = safeId(row?.id);
        if (!key || seen.has(key)) throw invalidResponse();
        seen.add(key);
        if (referenceIds.has(key) && (row.company == null || safeId(row.company?.id) === companyId)) {
          const label = tidy(row.description);
          if (label) mapped.set(key, label);
        }
      }
      if (Array.isArray(data)) {
        if (rows.length === 100) throw invalidResponse();
        return mapped;
      }
      if (data.last === true) return mapped;
      if (data.last !== false || !rows.length) throw invalidResponse();
    }
    throw invalidResponse();
  }

  async function dpSingleCompany(actor, companyId) {
    const data = await getDP(actor, 'companies');
    const rows = Array.isArray(data) ? data : data?.content;
    if (!Array.isArray(rows) || rows.length !== 1 ||
        (!Array.isArray(data) && data.last !== true) ||
        safeId(rows[0]?.id) !== companyId ||
        typeof rows[0]?.cnpj !== 'string' ||
        rows[0].cnpj.replace(/\D/g, '') !== env.SOLIDES_DP_COMPANY_CNPJ.replace(/\D/g, '')) {
      throw invalidResponse();
    }
  }
  const getGestaoDetail = async (actor, externalId) => {
    if (typeof externalId !== 'string' || !/^[1-9]\d{0,17}$/.test(externalId)) {
      throw new SolidesError(400, 'INVALID_EXTERNAL_ID', 'Identificador externo inválido.');
    }
    const { data, etag } = await providerGet({ base: GESTAO_BASE, path: 'colaboradores/' + externalId,
      token: configFor(actor, env).gestao, auth: 'Token token=', includeMeta: true, fetchImpl, timeoutMs });
    const mapped = mapCollaborator(data, configFor(actor, env).gestaoUnit);
    if (!mapped || mapped.externalId !== externalId) {
      throw new SolidesError(404, 'EXTERNAL_MEMBER_NOT_FOUND', 'Colaborador não encontrado na unidade configurada.');
    }
    const active = data.active === true ||
      (data.active == null && Object.hasOwn(data, 'dateDismissal') && (data.dateDismissal === null || data.dateDismissal === ''));
    if (!active || tidy(data.dateDismissal)) {
      throw new SolidesError(422, 'EXTERNAL_MEMBER_NOT_ACTIVE', 'Não foi possível confirmar vínculo ativo na Sólides.');
    }
    return { data, etag, profile: { name: mapped.name, positionId: mapped.positionId, position: mapped.position,
      departmentId: mapped.departmentId, department: mapped.department, unit: mapped.unit } };
  };
  return {
    status: actor => getSolidesStatus(actor, env),
    myStatus: actor => getMySolidesStatus(actor, env),
    async connection(actor, provider) {
      if (provider === 'gestao') {
        const data = await getGestao(actor, 'colaboradores', { page: 1, page_size: 1 });
        if (!Array.isArray(data) || data.length > 1) throw invalidResponse();
      } else if (provider === 'dp') {
        const raw = await getDP(actor, 'test', undefined, true);
        let greeting = raw;
        if (raw.trim().startsWith('"')) {
          try {
            greeting = JSON.parse(raw);
          } catch {
            throw invalidResponse();
          }
        }
        if (typeof greeting !== 'string' || !/^Hello,\s*\S/i.test(greeting.trim())) throw invalidResponse();
      } else {
        throw new SolidesError(404, 'UNKNOWN_PROVIDER', 'Provedor desconhecido.');
      }
      return { status: 'connected', checkedAt: new Date().toISOString() };
    },
    async verifyGestaoCollaborator(actor, externalId) {
      await getGestaoDetail(actor, externalId);
      return { verified: true };
    },

    async verifyMyWebPunchCredentials(actor,externalId,companyExternalId,credentials){
      if(env.SOLIDES_DP_WEB_PUNCH_ENABLED!=='true'||env.SOLIDES_DP_WEB_PUNCH_CONTRACT_CONFIRMED!=='true')throw unconfigured();
      const employee=await scopedDpEmployee(actor,externalId,companyExternalId);
      await dpSingleCompany(actor,companyExternalId);
      const sourcePin=typeof employee.pin==='string'?employee.pin:typeof employee.pin==='number'&&Number.isSafeInteger(employee.pin)?String(employee.pin):null;
      const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
      if(!sourcePin||!/^\d{1,16}$/.test(sourcePin)||!same(sourcePin,credentials.pin)||!same(env.SOLIDES_DP_PUNCH_EMPLOYER_CODE,credentials.employerCode))throw new SolidesError(400,'DP_PUNCH_CREDENTIALS','Credenciais não confirmadas para seu vínculo. Confira na Sólides.');
      return true;
    },
    async registerMyWebPunch(actor,externalId,companyExternalId,credentials,photoContent,location,stamp){
      if(env.SOLIDES_DP_WEB_PUNCH_ENABLED!=='true'||env.SOLIDES_DP_WEB_PUNCH_CONTRACT_CONFIRMED!=='true'||!String(env.SOLIDES_DP_PUNCH_PILOT_IDS||'').split(',').map(x=>x.trim()).includes(actor.id))throw unconfigured();
      await this.verifyMyWebPunchCredentials(actor,externalId,companyExternalId,credentials);
      // Only the provider may determine biometric validation, NSR and record type.
      const date=new Date(stamp.getTime()-10800000).toISOString().replace('Z','-03:00');
      const body={employeeId:Number(externalId),employerId:Number(companyExternalId),employerCode:credentials.employerCode,pin:credentials.pin,date,timezoneId:'America/Sao_Paulo',photoContent,...location};
      const result=await providerGet({base:'https://apis.tangerino.com.br/punch/',path:'register/web/1.1',token:configFor(actor,env).dp,auth:'Basic ',fetchImpl,timeoutMs,body});
      const punchId=safeId(result?.punchId),nsr=safeId(result?.nsr),time=Date.parse(result?.date);
      if(result?.success!==true||!punchId||!['APPROVED','PENDING'].includes(result.type)||safeId(result.employeeId)!==externalId||safeId(result.employerId)!==companyExternalId||!Number.isFinite(time)||Math.abs(time-stamp.getTime())>120000||(result.type==='APPROVED'&&!nsr))throw invalidResponse();
      return {status:result.type,punchId,date:new Date(time).toISOString(),nsr:nsr||null};
    },
    async myDpRequestReasons(actor,externalId,companyExternalId){
      await scopedDpEmployee(actor,externalId,companyExternalId);
      await dpSingleCompany(actor,companyExternalId);
      const rows=await getDP(actor,'v2/adjustments/reasons',{userType:'EMPLOYEE'});
      if(!Array.isArray(rows)||rows.length>500)throw invalidResponse();
      const seen=new Set();
      return rows.flatMap(row=>{
        const id=safeId(row?.id),name=tidy(row?.description);
        if(!id||!name||seen.has(id))throw invalidResponse();
        seen.add(id);
        // Only reasons clearly enabled for employees, without extra fields.
        if(row.active!==true||row.enabledForEmployees!==true||typeof row.fullDay!=='boolean'||row.limitRecord!==false||['requireHourMeter','requireKM','requireLicensePlate','requireOthers','requireRoute'].some(k=>row[k]!==false))return [];
        // Medical and attachment-based requests stay in the official portal.
        if(/atestado|m[eé]dic|afastamento|licen[cç]a|doen[cç]a/i.test(name))return [];
        return [{id,name,fullDay:row.fullDay}];
      });
    },
    async registerMyDpRequest(actor,externalId,companyExternalId,period,reasonId){
      if(env.SOLIDES_DP_REQUEST_WRITE_ENABLED!=='true'||env.SOLIDES_DP_REQUEST_CONTRACT_CONFIRMED!=='true')throw new SolidesError(503,'DP_REQUEST_WRITE_DISABLED','Envio oficial ainda em validação.');
      const reasons=await this.myDpRequestReasons(actor,externalId,companyExternalId);
      if(!reasons.some(row=>row.id===reasonId&&row.fullDay===period.fullDay)||![externalId,reasonId].every(id=>Number.isSafeInteger(Number(id))))throw new SolidesError(400,'INVALID_DP_REASON','Motivo não disponível para solicitação.');
      const body={employeeId:Number(externalId),adjustmentReasonId:Number(reasonId),startDate:period.startMs,endDate:period.endMs,fullDay:period.fullDay,status:'PENDENTE'};
      const result=await providerGet({base:DP_BASE,path:'adjustment/register/1.1',token:configFor(actor,env).dp,auth:'Basic ',fetchImpl,timeoutMs,body});
      const entity=result?.entity,id=safeId(entity?.id);
      const matches=row=>safeId(row?.id)===id&&row?.status==='PENDENTE'&&safeId(row.employeeDTO?.id)===externalId&&safeId(row.adjustmentReasonDTO?.id)===reasonId&&row.startDate===period.startMs&&row.endDate===period.endMs&&row.fullDay===period.fullDay;
      if(result?.registered!==true||!id||!matches(entity))throw invalidResponse();
      const confirmed=await getDP(actor,'adjustment/'+id);
      if(!matches(confirmed))throw invalidResponse();
      return {id,status:'PENDENTE'};
    },
    async myWorktime(actor,kind,externalId,companyExternalId,period){
      if(kind==='history')return readDpHistory(actor,externalId,companyExternalId,period);
      if(kind==='balance'&&env.SOLIDES_DP_BALANCE_READ_ENABLED!=='false')return readDpBalance(actor,externalId,companyExternalId,period);
      if(kind!=='adjustments')throw new SolidesError(503,'WORKTIME_PENDING','Consulta ainda em validação.');
      return readDpAdjustments(actor,externalId,companyExternalId,period);
    },
    async managedDpWorktime(actor,kind,externalId,companyExternalId,period){
      if(kind==='history')return readDpHistory(actor,externalId,companyExternalId,period,true);
      if(kind==='balance'&&env.SOLIDES_DP_BALANCE_READ_ENABLED!=='false')return readDpBalance(actor,externalId,companyExternalId,period,true);
      throw new SolidesError(503,'WORKTIME_PENDING','Consulta ainda indisponível.');
    },
    async managedDpAdjustments(actor,externalId,companyExternalId,period){
      return readDpAdjustments(actor,externalId,companyExternalId,period,true);
    },

    async myScheduleChanges(actor,externalId,companyExternalId,{year,month}){
      await scopedDpEmployee(actor,externalId,companyExternalId);
      const result=await getDP(actor,'employee-work-schedule/free-work-schedule/find-by-filter',{employeeId:externalId,month,year});
      const item=result?.item,employee=item?.employee,rows=item?.workSchedulesOfTheMonth;
      if(result?.code!==200||safeId(employee?.id)!==externalId||safeId(employee?.company?.id)!==companyExternalId||employee?.fired!==false||!Array.isArray(rows)||rows.length>31)throw invalidResponse();
      const seen=new Set(),changes=[];
      const maxDay=new Date(Date.UTC(year,month,0)).getUTCDate();
      for(const row of rows){
        const day=row?.dayOfmonth;
        if(row?.year!==year||row.month!==month||!Number.isInteger(day)||day<1||day>maxDay||seen.has(day))throw invalidResponse();
        seen.add(day);
        const schedule=row.workSchedule;
        if(schedule==null)continue;
        if(typeof schedule.replacementWorkSchedule!=='boolean')throw invalidResponse();
        if(!schedule.replacementWorkSchedule)continue;
        const name=tidy(schedule.name);
        if(!name||!safeId(schedule.id))throw invalidResponse();
        changes.push({date:`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`,name});
      }
      return {items:changes.sort((a,b)=>a.date.localeCompare(b.date)),validation:'partial'};
    },
    async myWeeklySchedule(actor,externalId,companyExternalId,managed=false){
      const employee=await scopedDpEmployee(actor,externalId,companyExternalId,managed);
      const assigned=safeId(employee.currentWorkSchedule?.id);
      if(!assigned)return {kind:'unassigned'};
      const current=await getDP(actor,'v2/employee-work-schedule/'+externalId);
      if(current?.cyclic===true)return {kind:'complex'};
      if(current?.cyclic!==false||!Array.isArray(current.days)||current.days.length>7)throw invalidResponse();
      const schedule=await getDP(actor,'employee-work-schedule/'+externalId);
      if(safeId(schedule?.id)!==assigned||!Array.isArray(schedule.workScheduleTimetableList)||schedule.workScheduleTimetableList.length>7)throw invalidResponse();
      const hour=value=>{
        if(!Number.isSafeInteger(value)||value<0||value>86400000||value%60000!==0)throw invalidResponse();
        const m=value/60000;
        return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
      };
      const names=['DOMINGO','SEGUNDA','TERCA','QUARTA','QUINTA','SEXTA','SABADO'];
      const actualDays=new Set(current.days.map(row=>row?.dayOfWeek));
      if(actualDays.size!==current.days.length||[...actualDays].some(day=>!names.includes(day)))throw invalidResponse();
      const seen=new Set();
      const days=schedule.workScheduleTimetableList.map(row=>{
        if(!Number.isInteger(row?.day)||row.day<1||row.day>7||seen.has(row.day)||!actualDays.has(names[row.day-1]))throw invalidResponse();
        seen.add(row.day);
        const shifts=[];
        for(let i=1;i<=6;i++){
          const start=row['startShift'+i],end=row['endShift'+i];
          if(start==null&&end==null)continue;
          if(start==null||end==null||start===end||start===86400000)throw invalidResponse();
          shifts.push({start:hour(start),end:hour(end),overnight:end<start});
        }
        if(!shifts.length)throw invalidResponse();
        return {day:row.day,shifts};
      });
      if(seen.size!==actualDays.size)throw invalidResponse();
      return {kind:'weekly',name:tidy(schedule.name),days:days.sort((a,b)=>a.day-b.day)};
    },

    async myProfiler(actor,externalId){
      if(!actor?.id||['DEVELOPER','SYSTEM','CLIENT'].includes(actor.role)||['SYSTEM','CLIENT'].includes(actor.effectiveRole))throw new SolidesError(403,'PROFILE_ACCESS_DENIED','Acesso negado.');
      const profile=await getGestaoDetail(actor,externalId);
      const row=await getGestao(actor,'profiler/'+externalId);
      if(safeId(row?.id)!==externalId)throw invalidResponse();
      return {name:profile.profile.name,profile:tidy(row.perfil,40),date:tidy(row.testDate,30),checkedAt:new Date().toISOString()};
    },

    async peopleRecords(actor,kind,query={}){
      if(actor?.role!=='ADMIN'||actor.effectiveRole==='SYSTEM')throw new SolidesError(403,'RECORDS_DENIED','Acesso restrito à gerência.');
      if(!['incidents','feedback','reviews','profiler'].includes(kind))throw new SolidesError(404,'UNKNOWN_RECORDS','Consulta desconhecida.');
      if(kind!=='reviews'&&Object.keys(query).length)throw new SolidesError(400,'INVALID_QUERY','Filtro não suportado.');
      const members=[];const seen=new Set();let ended=false;
      for(let page=1;page<=20;page++){
        const raw=await getGestao(actor,'colaboradores',{page,page_size:100,status:'todos'});
        if(!Array.isArray(raw)||raw.length>100)throw invalidResponse();
        for(const row of raw){const externalId=safeId(row?.id);if(!externalId||seen.has(externalId))throw invalidResponse();seen.add(externalId);const member=mapCollaborator(row,configFor(actor,env).gestaoUnit);if(member?.name)members.push(member);}
        if(raw.length<100){ended=true;break;}
      }
      if(!ended)throw invalidResponse();
      const range=kind==='reviews'?evaluationDates(query):null;
      const endpoints={incidents:'ocorrencias',feedback:'ocorrencias',reviews:'avaliacao_desempenhos',profiler:'profiler'};
      const records=await getGestao(actor,endpoints[kind],range?.params);
      return {items:projectPeopleRecords(kind,records,members),checkedAt:new Date().toISOString(),...(range?{from:range.from,to:range.to}:{})};
    },

    async gestaoInsights(actor) {
      const all=[];
      for(let page=1;page<=20;page++){
        const rows=await getGestao(actor,'colaboradores',{page,page_size:100,status:'todos'});
        if(!Array.isArray(rows)||rows.length>100)throw invalidResponse();
        all.push(...rows);
        if(rows.length<100){
          const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
          try{return projectGestaoInsights(all,env.SOLIDES_GESTAO_UNIT_NAME,today)}catch{throw invalidResponse()}
        }
      }
      throw invalidResponse();
    },

    async gestaoCatalogWages(actor){
      if(actor?.role!=='ADMIN'||actor.effectiveRole==='SYSTEM')throw new SolidesError(403,'CATALOG_ACCESS_DENIED','Acesso restrito à gerência.');
      const data=await getGestao(actor,'cargos');
      if(!Array.isArray(data)||data.length>10000)throw invalidResponse();
      const parse=value=>{
        if(typeof value==='number')return Number.isFinite(value)&&value>0?value:null;
        if(typeof value!=='string')return null;
        const raw=value.trim().replace(/^R\$\s*/,'');
        const numeric=/^\d{1,3}(?:\.\d{3})*,\d{2}$/.test(raw)?Number(raw.replace(/\./g,'').replace(',','.')):/^\d+(?:[.,]\d{1,2})?$/.test(raw)?Number(raw.replace(',','.')):NaN;
        return Number.isFinite(numeric)&&numeric>0?numeric:null;
      };
      return {items:data.filter(row=>row&&safeId(row.id)&&tidy(row.name)).map(row=>({externalId:safeId(row.id),name:tidy(row.name),minimumWage:parse(row.minimumWage)})),checkedAt:new Date().toISOString()};
    },

    async gestaoCatalog(actor, catalog) {
      if (!['cargos', 'departamentos'].includes(catalog)) throw new SolidesError(404, 'UNKNOWN_CATALOG', 'Catálogo desconhecido.');
      const data = await getGestao(actor, catalog);
      if (!Array.isArray(data) || data.length > 10000) throw invalidResponse();
      return { items: data.filter(row => row && safeId(row.id) && tidy(row.name))
        .map(row => ({ externalId: safeId(row.id), name: tidy(row.name) })) };
    },
    getGestaoDetail,
    async updateGestaoProfile(actor, externalId, etag, payload) {
      if (env.SOLIDES_GESTAO_PROFILE_WRITE_ENABLED !== 'true' ||
          env.SOLIDES_GESTAO_PROFILE_WRITE_CONTRACT_CONFIRMED !== 'true' ||
          actor?.role !== 'ADMIN' || actor.effectiveRole === 'SYSTEM') {
        throw new SolidesError(503, 'PROFILE_WRITE_DISABLED', 'Edição Gestão ainda não habilitada.');
      }
      if (!/^[1-9]\d{0,17}$/.test(externalId) || typeof etag !== 'string' ||
          !/^"[\x21\x23-\x7e]{1,200}"$/.test(etag)) throw invalidResponse();
      const allowed = ['name', 'email', 'cpf', 'positionId', 'departamentId'];
      if (!payload || Object.keys(payload).some(key => !allowed.includes(key)) ||
          typeof payload.name !== 'string' || !payload.name.trim() ||
          typeof payload.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) ||
          typeof payload.cpf !== 'string' || !/^\d{11}$/.test(payload.cpf) ||
          ['positionId', 'departamentId'].some(key => Object.hasOwn(payload, key) && safeId(payload[key]) === null)) {
        throw new SolidesError(400, 'INVALID_PROFILE_WRITE', 'Campos de atualização inválidos.');
      }
      const token = configFor(actor, env).gestao;
      if (!token) throw unconfigured();
      try {
        const response = await fetchImpl(new URL('colaboradores/' + externalId, GESTAO_BASE), {
          method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
          headers: { Authorization: 'Token token=' + token, 'Content-Type': 'application/json',
            Accept: 'application/json', 'If-Match': etag }, body: JSON.stringify(payload)
        });
        await response.body?.cancel();
        if ([409, 412].includes(response.status)) throw new SolidesError(409, 'PROFILE_CONFLICT', 'Registro mudou. Revise novamente.');
        if ([400, 401, 403, 404, 422, 429].includes(response.status)) {
          throw new SolidesError(502, 'PROFILE_WRITE_REJECTED', 'A Sólides recusou a edição.');
        }
        return { acknowledged: response.status === 201 };
      } catch (error) {
        if (error instanceof SolidesError) throw error;
        return { acknowledged: false };
      }
    },
    async collaborators(actor, query) {
      const { page, pageSize } = parseSolidesPagination(query);
      const data = await getGestao(actor, 'colaboradores', { page, page_size: pageSize, status: 'todos' });
      if (!Array.isArray(data) || data.length > pageSize) throw invalidResponse();
      return {
        items: data.map(row => mapCollaborator(row, configFor(actor, env).gestaoUnit)).filter(Boolean),
        page,
        pageSize,
        hasMore: data.length === pageSize
      };
    },
    async snapshotPage(actor, query) {
      const { page, pageSize } = parseSolidesPagination(query);
      const data = await getGestao(actor, 'colaboradores', { page, page_size: pageSize, status: 'todos' });
      if (!Array.isArray(data) || data.length > pageSize) throw invalidResponse();
      const unit = configFor(actor, env).gestaoUnit;
      const rows = [];
      const seen = new Set();
      for (const row of data) {
        if (!row || typeof row !== 'object' || !safeId(row.id) || seen.has(safeId(row.id))) {
          throw invalidResponse();
        }
        seen.add(safeId(row.id));
        if (row.unity != null && (typeof row.unity !== 'object' || Array.isArray(row.unity) ||
          (row.unity.name != null && typeof row.unity.name !== 'string'))) throw invalidResponse();
        const rowUnit = normalizeUnit(row.unity?.name);
        if (!rowUnit || rowUnit !== unit) continue;
        const mapped = mapCollaborator(row, unit);
        if (!mapped?.name || typeof row.active !== 'boolean' || (row.active && tidy(row.dateDismissal))) throw invalidResponse();
        rows.push(mapped);
      }
      return { items: rows, page, pageSize, rawLength: data.length, hasMore: data.length === pageSize };
    },

    async dpIdentityPairs(actor) {
      const {companyId, rows} = await dpEmployeeSnapshot(actor);
      const rhRows = [], seen = new Set();
      let complete = false;
      for(let page=1;page<=20;page++){
        const data=await getGestao(actor,'colaboradores',{page,page_size:100,status:'todos'});
        if(!Array.isArray(data)||data.length>100)throw invalidResponse();
        for(const row of data){
          const key=safeId(row?.id);
          if(!key||seen.has(key))throw invalidResponse();
          seen.add(key);
          if(normalizeUnit(row.unity?.name)!==configFor(actor,env).gestaoUnit)continue;
          if(typeof row.active!=='boolean'||!tidy(row.name)||(row.active&&tidy(row.dateDismissal)))throw invalidResponse();
          if(row.active)rhRows.push({id:key,cpf:row.idNumber,name:row.name});
        }
        if(data.length<100){complete=true;break;}
      }
      if(!complete)throw invalidResponse();
      try{
        const result=matchOfficialIdentities(rows.filter(r=>r.fired===false).map(r=>({id:r.id,cpf:r.cpf,name:r.name})),rhRows);
        return {companyId,...result};
      }catch{throw invalidResponse();}
    },
    async dpDirectory(actor, query) {
      const { page, pageSize } = parseSolidesPagination(query);
      const {companyId, rows} = await dpEmployeeSnapshot(actor);
      const items = rows.map(row=>({
        externalId:safeId(row.id), name:tidy(row.name), active:!row.fired,
        position:tidy(row.jobRoleDTO?.description), positionId:safeId(row.jobRoleDTO?.id),
        workplace:tidy(row.currentWorkplaceDTO?.name), workplaceId:safeId(row.currentWorkplaceDTO?.id),
        managerId:safeId(row.lastManager?.employee?.id), scheduleId:safeId(row.currentWorkSchedule?.id),
        recordsPunch:typeof row.recordsPunch==='boolean'?row.recordsPunch:null
      }));
      const activeIds = new Set(items.filter(row => row.active).map(row => row.externalId));
      const offset = (page - 1) * pageSize;
      const pageItems = items.slice(offset, offset + pageSize);
      const roleIds = new Set(pageItems.filter(row => !row.position && row.positionId).map(row => row.positionId));
      const roleNames = roleIds.size ? await dpRoleNames(actor, companyId, roleIds) : new Map();
      return {
        source: 'dp', page, pageSize, hasMore: offset + pageSize < items.length,
        items: pageItems.map(row => ({
          ...row, position: row.position || roleNames.get(row.positionId) || null,
          managerId: row.managerId !== row.externalId && activeIds.has(row.managerId) ? row.managerId : null
        }))
      };
    },
    async dpCatalog(actor, catalog, query) {
      if (!Object.hasOwn(dpCatalogs, catalog)) throw new SolidesError(404, 'UNKNOWN_CATALOG', 'Catálogo desconhecido.');
      const { page, pageSize } = parseSolidesPagination(query);
      const companyId = await dpCompany(actor);
      const [path, project] = dpCatalogs[catalog];
      const data = await getDP(actor, path, { page: page - 1, size: pageSize });
      if (!data || !Array.isArray(data.content) || data.content.length > pageSize ||
          data.content.some(row => !safeId(row?.id) || (row?.company != null && !safeId(row.company?.id)))) throw invalidResponse();
      const unscoped = data.content.some(row => row.company == null);
      if (unscoped) await dpSingleCompany(actor, companyId);
      return {
        items: data.content.filter(row => row.company == null || safeId(row.company.id) === companyId)
          .map(row => ({ externalId: safeId(row.id), ...project(row) })),
        page,
        pageSize,
        hasMore: typeof data.last === 'boolean' ? !data.last : data.content.length === pageSize
      };
    }
  };
}
