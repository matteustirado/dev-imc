import bcrypt from 'bcrypt';
import prisma from '../src/config/db.js';

async function main() {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
    console.error('Seed bloqueado em produção. Defina ALLOW_PRODUCTION_SEED=true com credenciais via ambiente apenas no bootstrap inicial.');
    process.exit(1);
  }

  const adminUsername = String(
    process.env.SEED_ADMIN_USERNAME || (isProd ? '' : 'matteustirado')
  ).trim();
  const adminPassword = String(
    process.env.SEED_ADMIN_PASSWORD || (isProd ? '' : 'admin123')
  );
  const unitName = String(process.env.SEED_UNIT_NAME || "Ipanema Men's Club").trim();

  if (!adminUsername || adminPassword.length < 8) {
    if (isProd) {
      console.error('Em produção, informe SEED_ADMIN_USERNAME e SEED_ADMIN_PASSWORD (mínimo 8 caracteres).');
      process.exit(1);
    }
  }

  console.log('Iniciando o Seed do banco de dados...');

  const unit = await prisma.unit.upsert({
    where: {
      id: 'ipanema-mens-club-main-unit'
    },
    update: {
      name: unitName
    },
    create: {
      id: 'ipanema-mens-club-main-unit',
      name: unitName,
      timezone: 'America/Sao_Paulo'
    }
  });

  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: {
      username: adminUsername
    },
    update: {
      password: passwordHash,
      unitId: unit.id,
      role: 'DEVELOPER',
      isActive: true
    },
    create: {
      name: 'Desenvolvedor',
      username: adminUsername,
      password: passwordHash,
      role: 'DEVELOPER',
      unitId: unit.id,
      isActive: true
    }
  });

  console.log('Seed concluído com sucesso.');
  console.log(`Unidade: ${unit.name}`);
  console.log(`Usuário DEV: ${admin.username}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });