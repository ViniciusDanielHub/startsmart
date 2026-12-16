import crypto from 'node:crypto';
import { promisify } from 'node:util';
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  console.error('Falta DATABASE_URL. Copie .env.example para .env e preencha.');
  process.exit(1);
}

export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
db.on('error', erro => console.error('Banco:', erro.message));

export async function prepararBanco() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS ss_usuarios (
      id SERIAL PRIMARY KEY,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      papel TEXT NOT NULL DEFAULT 'aluno' CHECK (papel IN ('admin','aluno')),
      ativo BOOLEAN NOT NULL DEFAULT TRUE,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS ss_sessoes (
      token_hash TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES ss_usuarios(id) ON DELETE CASCADE,
      expira TIMESTAMPTZ NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ss_recursos (
      id SERIAL PRIMARY KEY,
      secao TEXT NOT NULL CHECK (secao IN ('juju','biblioteca','community')),
      titulo TEXT NOT NULL,
      url TEXT NOT NULL
    );
  `);
}

const scrypt = promisify(crypto.scrypt);

export async function gerarHash(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  return `${sal}:${(await scrypt(senha, sal, 64)).toString('hex')}`;
}

export async function conferirSenha(senha, guardado) {
  const [sal, hash] = guardado.split(':');
  return crypto.timingSafeEqual(await scrypt(senha, sal, 64), Buffer.from(hash, 'hex'));
}

export const novaSenha = () => crypto.randomBytes(9).toString('base64url');
