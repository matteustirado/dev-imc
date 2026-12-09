import { PrismaClient } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import mariadb from 'mariadb';

// Validação rigorosa: impede a aplicação de subir sem as variáveis de segurança
if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_PASS || !process.env.DB_NAME) {
  throw new Error('❌ Faltam variáveis de ambiente do banco de dados no arquivo .env');
}

const pool = mariadb.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  connectionLimit: 10,
});

const adapter = new PrismaMariaDb(pool);

const prisma = new PrismaClient({
  adapter,
});

export default prisma;