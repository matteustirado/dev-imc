
import { createHash } from 'node:crypto';
import { canAuthenticateStaff } from './staffPortalPolicy.js';
import { isStaffPortalRole, isSystemTerminalPosition, normalizeText } from '../utils/rbac.js';

const usernamePattern = /^[a-z0-9._]{3,30}$/;
export const normalizePortalLinkUsername = value => String(value ?? '').trim().replace(/^@/, '').toLowerCase();
const normName = value => normalizeText(value).replace(/\s+/g, ' ');
const email = value => String(value ?? '').trim().toLowerCase();

function validCpf(value) {
  const digits = String(value ?? '').replace(/[.\-\s]/g, '');
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return null;
  for (let n = 9; n < 11; n++) {
    const sum = [...digits.slice(0, n)].reduce((acc, d, i) => acc + Number(d) * (n + 1 - i), 0);
    const check = (sum * 10) % 11;
    if ((check === 10 ? 0 : check) !== Number(digits[n])) return null;
  }
  return digits;
}
function dateKey(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}
function eligibleStaff(staff, unitId) {
  return Boolean(staff?.id && staff.unitId === unitId && canAuthenticateStaff(staff) &&
    isStaffPortalRole(staff.role) && !isSystemTerminalPosition(staff.role, staff.staffProfile?.position));
}
export function checkExistingPortalLink({ username, staff, client, unitId, staffOtherMirror, otherStaffEmail, otherClientEmail }) {
  if (!staff || !client) return 'NOT_FOUND';
  if (!eligibleStaff(staff, unitId) || client.unitId !== unitId) return 'INELIGIBLE_OR_UNIT_MISMATCH';
  if (staff.username !== username || client.username !== username) return 'USERNAME_MISMATCH';
  if ((client.mirrorStaffUserId && client.mirrorStaffUserId !== staff.id) || (staffOtherMirror && staffOtherMirror.id !== client.id)) return 'LINK_CONFLICT';
  if (otherStaffEmail || otherClientEmail) return 'EMAIL_CONFLICT';
  if (client.mirrorStaffUserId === staff.id) return 'ALREADY_LINKED';
  const cpf = validCpf(staff.staffProfile?.cpf);
  const birthDate = dateKey(staff.staffProfile?.birthDate);
  if (!cpf || !birthDate || !validCpf(client.cpf) || !dateKey(client.birthDate)) return 'IDENTITY_INCOMPLETE';
  if (cpf !== validCpf(client.cpf) || birthDate !== dateKey(client.birthDate) ||
      !normName(staff.name) || normName(staff.name) !== normName(client.fullName)) return 'IDENTITY_MISMATCH';
  return 'READY';
}
function planDigest(actor, unitId, entries) {
  // No CPF, birth date, e-mail or credential appears in the output or audit.
  // A changed identity is independently checked again before application.
  return createHash('sha256').update(JSON.stringify([actor.id,unitId,entries.map(({username,staffId,clientId})=>[username,staffId,clientId])])).digest('hex');
}
function fail(code) { throw Object.assign(new Error(code), {code}); }

export async function linkStaffPortalAccountsTx(tx, { actorUsername, unitId: requestedUnitId, usernames, applyDigest = null }) {
  const actorName = normalizePortalLinkUsername(actorUsername);
  if (!usernamePattern.test(actorName) || !Array.isArray(usernames) || !usernames.length || usernames.length > 20) fail('INVALID_ARGUMENTS');
  const names = [...new Set(usernames.map(normalizePortalLinkUsername))].sort();
  if (names.length !== usernames.length || names.some(n=>!usernamePattern.test(n))) fail('INVALID_ARGUMENTS');
  const actor = await tx.user.findUnique({where:{username:actorName},select:{id:true,username:true,unitId:true,role:true,isActive:true,password:true,staffProfile:{select:{position:true}}}});
  if (!actor || actor.username !== actorName || !['ADMIN','DEVELOPER'].includes(actor.role) || !eligibleStaff(actor,actor.unitId)) fail('NOT_AUTHORIZED');
  const unitId = requestedUnitId || actor.unitId;
  if (unitId !== actor.unitId || (applyDigest && !requestedUnitId)) fail('UNIT_MISMATCH');

  const entries = [];
  for (const username of names) {
    const staff = await tx.user.findUnique({where:{username},select:{id:true,username:true,unitId:true,role:true,isActive:true,password:true,name:true,email:true,staffProfile:{select:{position:true,cpf:true,birthDate:true}}}});
    const client = await tx.clientAccount.findUnique({where:{username},select:{id:true,unitId:true,username:true,fullName:true,email:true,cpf:true,birthDate:true,mirrorStaffUserId:true}});
    const staffOtherMirror = staff ? await tx.clientAccount.findUnique({where:{mirrorStaffUserId:staff.id},select:{id:true}}) : null;
    const otherStaffEmail = client && email(client.email)
      ? await tx.user.findFirst({where:{email:email(client.email),id:{not:staff?.id ?? ''}},select:{id:true}}) : null;
    const otherClientEmail = staff && email(staff.email)
      ? await tx.clientAccount.findFirst({where:{email:email(staff.email),id:{not:client?.id ?? ''}},select:{id:true}}) : null;
    const status = checkExistingPortalLink({username,staff,client,unitId,staffOtherMirror,otherStaffEmail,otherClientEmail});
    entries.push({username,staffId:staff?.id ?? null,clientId:client?.id ?? null,status});
  }
  const ready = entries.every(row=>['READY','ALREADY_LINKED'].includes(row.status));
  const digest = ready ? planDigest(actor,unitId,entries) : null;
  if (!applyDigest) return {unitId,entries:entries.map(({username,status})=>({username,status})),ready,digest,applied:0};
  if (!ready) fail('IDENTITY_OR_CONFLICT_REVIEW_REQUIRED');
  if (digest !== applyDigest) fail('REVIEW_PLAN_CHANGED');
  let applied = 0;
  for (const entry of entries) {
    if (entry.status === 'ALREADY_LINKED') continue;
    const linked = await tx.clientAccount.updateMany({where:{id:entry.clientId,unitId,username:entry.username,mirrorStaffUserId:null},data:{mirrorStaffUserId:entry.staffId}});
    if (linked.count !== 1) fail('LINK_CONFLICT');
    await tx.clientPortalSession.deleteMany({where:{clientId:entry.clientId}});
    await tx.auditEvent.create({data:{unitId,actorId:actor.id,action:'STAFF_PORTAL_ACCOUNT_LINKED',entityType:'ClientAccount',entityId:entry.clientId,details:{staffUserId:entry.staffId,verification:'CPF_BIRTHDATE_NAME',sessionRevoked:true}}});
    applied++;
  }
  return {unitId,entries:entries.map(({username})=>({username,status:'LINKED'})),ready:true,digest,applied};
}
