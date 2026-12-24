import prisma from '../config/db.js';
import { linkStaffPortalAccountsTx } from '../services/staffPortalLink.service.js';

const args = process.argv.slice(2);
const params = { usernames: [] };
try {
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i], value = args[i + 1];
    if (!value || value.startsWith('--')) throw new Error('INVALID_ARGUMENTS');
    if (flag === '--actor') params.actorUsername = value;
    else if (flag === '--unit') params.unitId = value;
    else if (flag === '--user') params.usernames.push(value);
    else if (flag === '--apply' && /^[a-f0-9]{64}$/.test(value)) params.applyDigest = value;
    else throw new Error('INVALID_ARGUMENTS');
  }
  const result = await prisma.$transaction(tx => linkStaffPortalAccountsTx(tx, params), { isolationLevel: 'Serializable', timeout: 15000 });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ready) process.exitCode = 2;
} catch (error) {
  // Never print DB exception payloads that can contain personal data.
  console.error('Vínculo interrompido; transação revertida: ' + (error.code || 'INVALID_ARGUMENTS'));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
