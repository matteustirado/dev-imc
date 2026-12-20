import bcrypt from 'bcrypt';
import prisma from '../config/db.js';
import { QA_UNIT } from '../services/qaShift.service.js';

const name = 'Vórtice — Homologação';
const accounts = [
  { username: 'vortice.qa.dev', name: 'DEV Homologação', role: 'DEVELOPER', password: process.env.QA_DEV_PASSWORD },
  { username: 'vortice.qa.operador', name: 'Operador Homologação', role: 'RECEPTION', password: process.env.QA_OPERATOR_PASSWORD }
];

async function main() {
  if (process.env.PROVISION_VORTICE_QA_ONLY !== 'YES') {
    throw new Error('Provisionamento desabilitado. Confira o banco de destino e a autorização.');
  }
  if (accounts.some(({ password }) => !password || password.length < 16 || Buffer.byteLength(password, 'utf8') > 72) ||
    accounts[0].password === accounts[1].password) {
    throw new Error('Use duas senhas de teste distintas, com ao menos 16 caracteres e até 72 bytes.');
  }

  const users = await Promise.all(accounts.map(async ({ password, ...account }) => ({
    ...account, password: await bcrypt.hash(password, 12)
  })));

  const unit = await prisma.$transaction(async (tx) => {
    const [existing, existingUsers] = await Promise.all([
      tx.unit.findFirst({ where: { name }, select: { id: true } }),
      tx.user.count({ where: { username: { in: users.map(({ username }) => username) } } })
    ]);
    if (existing || existingUsers) throw new Error('A unidade ou as contas QA já existem. Nada foi alterado.');

    const created = await tx.unit.create({ data: { name, timezone: 'America/Sao_Paulo' } });
    const unitId = created.id;
    const dev = await tx.user.create({ data: { ...users[0], unitId } });
    await tx.user.create({ data: { ...users[1], unitId } });
    await tx.unitSettings.create({ data: {
      unitId, companyName: name, basePrice: 20, nfcEnabled: false,
      returnsEnabled: true, returnTimeLimit: 60, autoPrintEnabled: false, cashDrawerPulse: false
    } });
    const tier = await tx.lockerTier.create({ data: {
      unitId, name: 'Homologação', price: 0, width: 30, height: 30, depth: 30
    } });
    await tx.locker.createMany({ data: ['QA01', 'QA02', 'QA03'].map((number) => ({ unitId, tierId: tier.id, number })) });
    const category = await tx.category.create({ data: { unitId, name: 'Itens de teste', group: 'Adicionais' } });
    await tx.product.create({ data: {
      unitId, categoryId: category.id, name: 'Adicional fictício QA', kind: 'ADDITIONAL', price: 10
    } });
    await tx.auditEvent.create({ data: {
      unitId, actorId: dev.id, action: QA_UNIT, entityType: 'Unit', entityId: unitId,
      details: { version: 1, syntheticOnly: true }
    } });
    return created;
  });

  console.log('Unidade de homologação criada: ' + unit.id);
  console.log('Contas: ' + accounts.map(({ username }) => username).join(', '));
}

main().catch((error) => {
  console.error('Provisionamento interrompido: ' + error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
