import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { db, bancoLocal, prepararBanco, gerarHash, conferirSenha, novaSenha } from './banco.js';
import { enviarEmail } from './email.js';
import { teste } from './teste.js';
import { corrigir } from './corrigir.js';
import { resumo } from './estatisticas.js';
import { caixa, aviso, erro as mostrarErro, negrito, cinza, verde, link } from './visual.js';

const raiz = path.join(import.meta.dirname, '..');
const producao = process.env.NODE_ENV === 'production';
const DIAS = 7;
const HORAS_ADMIN = 8;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
if (!ADMIN_EMAIL) {
  console.error(producao ? 'Falta ADMIN_EMAIL: o painel admin fica desativado.' : 'Aviso: defina ADMIN_EMAIL no .env para restringir o painel a um único e-mail.');
}
const app = express();
app.disable('x-powered-by');
if (producao) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  if (producao) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});

// Bloqueia alterações vindas de outros sites (o navegador envia o Origin).
app.use('/api', (req, res, next) => {
  const origem = req.headers.origin;
  const igual = !origem || (URL.canParse(origem) && new URL(origem).host === req.headers.host);
  if (req.method !== 'GET' && !igual) return res.status(403).json({ erro: 'Origem não permitida.' });
  next();
});
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api', express.json({ limit: '12kb' }));

// Só aceita alterações enviadas em JSON (bloqueia formulários de outros sites).
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ ok: false });
  next();
});

const hashToken = t => crypto.createHash('sha256').update(t).digest('hex');
const lerToken = req => /(?:^|;\s*)ss_sessao=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1];
const cookie = { httpOnly: true, sameSite: 'lax', secure: producao, path: '/' };

async function usuarioDaSessao(req) {
  const token = lerToken(req);
  if (!token) return null;
  const { rows } = await db.query(
    `SELECT u.id, u.nome, u.email, u.papel FROM ss_sessoes s JOIN ss_usuarios u ON u.id = s.usuario_id
     WHERE s.token_hash = $1 AND s.expira > now() AND u.ativo`, [hashToken(token)]);
  return rows[0] ?? null;
}

// Só é admin quem tem papel 'admin' E o e-mail definido em ADMIN_EMAIL.
const ehAdmin = u => Boolean(u && ADMIN_EMAIL && u.papel === 'admin' && u.email.toLowerCase() === ADMIN_EMAIL);

const exigir = papel => async (req, res, next) => {
  req.usuario = await usuarioDaSessao(req);
  if (!req.usuario) return res.status(401).json({ erro: 'Faça login.' });
  if (papel === 'admin' ? !ehAdmin(req.usuario) : papel && req.usuario.papel !== papel) {
    return res.status(403).json({ erro: 'Acesso negado.' });
  }
  next();
};

async function abrirSessao(res, usuarioId, horas) {
  const token = crypto.randomBytes(32).toString('hex');
  await db.query('DELETE FROM ss_sessoes WHERE expira < now()');
  await db.query('INSERT INTO ss_sessoes VALUES ($1, $2, now() + make_interval(hours => $3))', [hashToken(token), usuarioId, horas]);
  res.cookie('ss_sessao', token, { ...cookie, maxAge: horas * 3600000 });
}

const tentativas = new Map();
app.post('/api/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const senha = String(req.body?.senha ?? '');
  const agora = Date.now();
  const chave = `${req.ip}|${email}`;
  const recentes = (tentativas.get(chave) ?? []).filter(t => t > agora - 900000);
  if (recentes.length >= 8) return res.status(429).json({ erro: 'Muitas tentativas. Aguarde 15 minutos.' });
  tentativas.set(chave, [...recentes, agora]);

  const { rows } = await db.query('SELECT * FROM ss_usuarios WHERE email = $1 AND ativo', [email]);
  // Contas de admin não entram por aqui: só pelo login do painel (/api/admin/login).
  if (!rows[0] || rows[0].papel !== 'aluno' || senha.length > 200 || !(await conferirSenha(senha, rows[0].senha_hash))) {
    return res.status(401).json({ erro: 'Não foi possível entrar. Confira o e-mail e a senha.' });
  }
  tentativas.delete(chave);
  await abrirSessao(res, rows[0].id, DIAS * 24);
  res.json({ ok: true, papel: rows[0].papel });
});

app.post('/api/sair', async (req, res) => {
  const token = lerToken(req);
  if (token) await db.query('DELETE FROM ss_sessoes WHERE token_hash = $1', [hashToken(token)]);
  res.clearCookie('ss_sessao', cookie).json({ ok: true });
});

app.get('/api/eu', exigir(), (req, res) => res.json(req.usuario));

app.post('/api/senha', exigir(), async (req, res) => {
  const atual = String(req.body?.atual ?? '');
  const nova = String(req.body?.nova ?? '');
  if (nova.length < 8 || nova.length > 200) return res.status(422).json({ erro: 'A nova senha precisa ter de 8 a 200 caracteres.' });
  const { rows } = await db.query('SELECT senha_hash FROM ss_usuarios WHERE id = $1', [req.usuario.id]);
  if (atual.length > 200 || !(await conferirSenha(atual, rows[0].senha_hash))) {
    return res.status(403).json({ erro: 'A senha atual não confere.' });
  }
  await db.query('UPDATE ss_usuarios SET senha_hash = $1 WHERE id = $2', [await gerarHash(nova), req.usuario.id]);
  // Encerra as outras sessões deste usuário; a atual continua.
  await db.query('DELETE FROM ss_sessoes WHERE usuario_id = $1 AND token_hash <> $2', [req.usuario.id, hashToken(lerToken(req))]);
  res.json({ ok: true });
});

app.get('/api/recursos/:secao', exigir(), async (req, res) => {
  const { rows } = await db.query('SELECT titulo, url FROM ss_recursos WHERE secao = $1 ORDER BY titulo', [req.params.secao]);
  res.json(rows);
});

app.use('/api/podcasts', exigir(), express.static(path.join(raiz, 'Podcasts_privados'), { cacheControl: false }));

// ---- Login do admin: limite por IP (trocar o e-mail não ajuda), só o ADMIN_EMAIL entra ----
const tentativasAdmin = new Map();
let hashFalso;
app.post('/api/admin/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const senha = String(req.body?.senha ?? '');
  const agora = Date.now();
  const recentes = (tentativasAdmin.get(req.ip) ?? []).filter(t => t > agora - 900000);
  if (recentes.length >= 5) return res.status(429).json({ erro: 'Muitas tentativas. Aguarde 15 minutos.' });
  tentativasAdmin.set(req.ip, [...recentes, agora]);

  const negar = () => res.status(401).json({ erro: 'Não foi possível entrar. Confira o e-mail e a senha.' });
  const { rows } = ADMIN_EMAIL && email === ADMIN_EMAIL
    ? await db.query(`SELECT * FROM ss_usuarios WHERE email = $1 AND papel = 'admin' AND ativo`, [email])
    : { rows: [] };
  // Sem conta válida, faz a mesma conta de hash para não revelar nada pelo tempo de resposta.
  hashFalso ??= await gerarHash('falso');
  const certa = await conferirSenha(senha.slice(0, 200), rows[0]?.senha_hash ?? hashFalso);
  if (!rows[0] || senha.length > 200 || !certa) return negar();

  tentativasAdmin.delete(req.ip);
  await abrirSessao(res, rows[0].id, HORAS_ADMIN);
  res.json({ ok: true });
});

// ---- A página e o script do painel só são entregues ao admin logado; os demais veem a tela de login ----
const pastaAdmin = path.join(raiz, 'Admin');
app.get(['/admin', '/admin.html', '/admin.js'], async (req, res) => {
  const logado = ehAdmin(await usuarioDaSessao(req));
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY' });
  if (req.path === '/admin.js') return logado ? res.sendFile('admin.js', { root: pastaAdmin }) : res.sendStatus(404);
  res.sendFile(logado ? 'admin.html' : 'entrar.html', { root: pastaAdmin });
});

// ---- Administração ----
const admin = express.Router();
admin.use(exigir('admin'));

admin.get('/alunos', async (req, res) => {
  const { rows } = await db.query(`SELECT id, nome, email, ativo FROM ss_usuarios WHERE papel = 'aluno' ORDER BY nome`);
  res.json(rows);
});

async function entregarSenha(res, { nome, email }, senha) {
  const enviado = await enviarEmail({
    para: email,
    assunto: 'Start Smart - Seu acesso',
    texto: `Olá, ${nome}!\n\nAcesse: ${process.env.URL_LOGIN}\nLogin: ${email}\nSenha: ${senha}\n`,
  });
  res.json({ ok: true, email, senha: enviado ? null : senha, enviado });
}

admin.post('/alunos', async (req, res) => {
  const nome = String(req.body?.nome ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (nome.length < 2 || nome.length > 100 || email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(422).json({ erro: 'Confira o nome e o e-mail.' });
  }
  const senha = novaSenha();
  const { rowCount } = await db.query(
    'INSERT INTO ss_usuarios (nome, email, senha_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING',
    [nome, email, await gerarHash(senha)]);
  if (!rowCount) return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
  await entregarSenha(res, { nome, email }, senha);
});

admin.post('/alunos/:id/editar', async (req, res) => {
  const id = Number(req.params.id) | 0;
  const nome = String(req.body?.nome ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (nome.length < 2 || nome.length > 100 || email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(422).json({ erro: 'Confira o nome e o e-mail.' });
  }
  try {
    const { rowCount } = await db.query(
      `UPDATE ss_usuarios SET nome = $1, email = $2 WHERE id = $3 AND papel = 'aluno'`, [nome, email, id]);
    if (!rowCount) return res.status(404).json({ erro: 'Aluno não encontrado.' });
    res.json({ ok: true });
  } catch (erro) {
    if (erro.code === '23505') return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
    throw erro;
  }
});

admin.post('/alunos/:id/senha', async (req, res) => {
  const id = Number(req.params.id) | 0;
  const senha = novaSenha();
  const { rows } = await db.query(
    `UPDATE ss_usuarios SET senha_hash = $1 WHERE id = $2 AND papel = 'aluno' RETURNING nome, email`,
    [await gerarHash(senha), id]);
  if (!rows[0]) return res.status(404).json({ erro: 'Aluno não encontrado.' });
  await db.query('DELETE FROM ss_sessoes WHERE usuario_id = $1', [id]);
  await entregarSenha(res, rows[0], senha);
});

admin.post('/alunos/:id/ativo', async (req, res) => {
  const id = Number(req.params.id) | 0;
  await db.query(`UPDATE ss_usuarios SET ativo = $1 WHERE id = $2 AND papel = 'aluno'`, [req.body?.ativo === true, id]);
  if (req.body?.ativo !== true) await db.query('DELETE FROM ss_sessoes WHERE usuario_id = $1', [id]);
  res.json({ ok: true });
});

admin.post('/alunos/:id/excluir', async (req, res) => {
  // As sessões do aluno são apagadas junto (ON DELETE CASCADE).
  const { rowCount } = await db.query(`DELETE FROM ss_usuarios WHERE id = $1 AND papel = 'aluno'`, [Number(req.params.id) | 0]);
  if (!rowCount) return res.status(404).json({ erro: 'Aluno não encontrado.' });
  res.json({ ok: true });
});

admin.get('/recursos', async (req, res) => {
  res.json((await db.query('SELECT * FROM ss_recursos ORDER BY secao, titulo')).rows);
});

admin.post('/recursos', async (req, res) => {
  const { secao } = req.body ?? {};
  const titulo = String(req.body?.titulo ?? '').trim();
  const url = String(req.body?.url ?? '').trim();
  if (!['juju', 'biblioteca', 'community'].includes(secao) || !titulo || !URL.canParse(url) || new URL(url).protocol !== 'https:') {
    return res.status(422).json({ erro: 'Informe seção, título e um link https.' });
  }
  await db.query('INSERT INTO ss_recursos (secao, titulo, url) VALUES ($1, $2, $3)', [secao, titulo, url]);
  res.json({ ok: true });
});

admin.post('/recursos/:id/excluir', async (req, res) => {
  await db.query('DELETE FROM ss_recursos WHERE id = $1', [Number(req.params.id) | 0]);
  res.json({ ok: true });
});

admin.get('/estatisticas', async (req, res) => res.json(await resumo()));

app.use('/api/admin', admin);
app.post('/api/corrigir', exigir(), corrigir);
app.post('/api/teste', teste);
app.use(express.static(path.join(raiz, 'Publicar')));

app.use((erro, req, res, next) => {
  console.error(erro.message);
  res.status(erro.status ?? 500).json({ ok: false, erro: 'Erro no servidor.' });
});

await prepararBanco();
const porta = process.env.PORT || 3000;
app.listen(porta, (falha) => {
  if (falha) {
    mostrarErro(falha.code === 'EADDRINUSE'
      ? `A porta ${porta} já está em uso. Feche outra janela do Start Smart e tente de novo.`
      : falha.message);
    process.exit(1);
  }
  const url = `http://localhost:${porta}`;
  caixa([
    `${verde(negrito('✓ Start Smart está no ar!'))}`,
    '',
    `Site            ${link(url)}`,
    `Área do aluno   ${link(url + '/alunos.html')}`,
    `Painel admin    ${link(url + '/admin.html')}`,
    '',
    cinza(bancoLocal ? 'Banco de dados: local (pasta .dados)' : 'Banco de dados: Neon (nuvem)'),
    cinza('Para desligar: pressione Ctrl+C ou feche esta janela.'),
  ]);
  if (!fs.existsSync(path.join(raiz, 'Podcasts_privados'))) {
    aviso('A pasta Podcasts_privados não foi encontrada: o podcast dos alunos ficará vazio.\n');
  }
});
