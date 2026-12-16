import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';

// Com DATABASE_URL usa o Postgres da nuvem (Neon). Sem ela, usa um banco local
// automático na pasta .dados, que não precisa de instalação (só para testes locais).
export const bancoLocal = !process.env.DATABASE_URL;
if (bancoLocal && process.env.NODE_ENV === 'production') {
  console.error('Falta DATABASE_URL. Copie .env.example para .env e preencha.');
  process.exit(1);
}

async function abrirBancoLocal() {
  const { PGlite } = await import('@electric-sql/pglite');
  const pasta = path.join(import.meta.dirname, '..', '.dados');
  fs.mkdirSync(pasta, { recursive: true });
  const local = new PGlite(path.join(pasta, 'banco'));
  await local.waitReady;
  return {
    async query(texto, params) {
      const r = params?.length ? await local.query(texto, params) : (await local.exec(texto)).at(-1);
      return { rows: r?.rows ?? [], rowCount: r?.affectedRows ?? 0 };
    },
    end: () => local.close(),
  };
}

export const db = bancoLocal ? await abrirBancoLocal() : new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
db.on?.('error', erro => console.error('Banco:', erro.message));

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
    CREATE TABLE IF NOT EXISTS ss_regras_uso (
      mes TEXT NOT NULL,
      lang TEXT NOT NULL,
      origem TEXT NOT NULL,
      regra TEXT NOT NULL,
      total INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (mes, lang, origem, regra)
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
