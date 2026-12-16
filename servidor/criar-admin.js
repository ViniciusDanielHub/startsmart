import { db, prepararBanco, gerarHash, novaSenha } from './banco.js';

const [emailArg, ...nomeArg] = process.argv.slice(2);
const email = emailArg?.trim().toLowerCase();
if (!email?.includes('@')) {
  console.error('Uso: npm run criar-admin -- email@exemplo.com "Seu Nome"');
  process.exit(1);
}
const permitido = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
if (permitido && email !== permitido) {
  console.error(`Este e-mail não é o ADMIN_EMAIL (${permitido}). Nada foi alterado.`);
  process.exit(1);
}
await prepararBanco();
const senha = novaSenha();
await db.query(
  `INSERT INTO ss_usuarios (nome, email, senha_hash, papel) VALUES ($1, $2, $3, 'admin')
   ON CONFLICT (email) DO UPDATE SET senha_hash = EXCLUDED.senha_hash, papel = 'admin', ativo = TRUE`,
  [nomeArg.join(' ') || 'Administrador', email, await gerarHash(senha)],
);
console.log(`Administrador pronto.\n  E-mail: ${email}\n  Senha:  ${senha}`);
await db.end();
