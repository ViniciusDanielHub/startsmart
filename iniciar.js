// Prepara tudo e liga o Start Smart. Usado por Iniciar-Mac.command e Iniciar-Windows.bat.
// Usa só recursos do Node até as dependências estarem instaladas.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawn } from 'node:child_process';
import { caixa, cabecalho, ok, aviso, erro, passo, comEspera, negrito, cinza, verde, amarelo, roxo } from './servidor/visual.js';

const raiz = import.meta.dirname;
const dir = (...p) => path.join(raiz, ...p);
const [maior, menor] = process.versions.node.split('.').map(Number);
const TOTAL = 4;

cabecalho('instalação e início');

if (maior < 22 || (maior === 22 && menor < 9)) {
  erro(`Seu Node.js é o ${process.versions.node}, e o projeto precisa do 22.9 ou mais novo.`);
  console.log(`    Dê dois cliques em ${negrito('Iniciar-Mac.command')} (Mac) ou ${negrito('Iniciar-Windows.bat')} (Windows):`);
  console.log('    eles baixam a versão certa sozinhos.\n');
  process.exit(1);
}

function rodar(comando, args, opcoes = {}) {
  return new Promise(resolve => {
    let saida = '';
    const filho = spawn(comando, args, { cwd: raiz, shell: false, ...opcoes });
    filho.stdout?.on('data', d => { saida += d; });
    filho.stderr?.on('data', d => { saida += d; });
    filho.on('error', e => resolve({ codigo: 1, saida: saida + e.message }));
    filho.on('close', codigo => resolve({ codigo, saida }));
  });
}

function acharNpm() {
  const base = path.dirname(process.execPath);
  const candidatos = [
    path.join(base, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.join(base, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  return candidatos.find(fs.existsSync);
}

// 1. Node
passo(1, TOTAL, 'Verificando o Node.js');
ok(`Node.js ${process.versions.node} pronto`);

// 2. Dependências
passo(2, TOTAL, 'Preparando os componentes do site');
const marca = dir('node_modules', '.start-smart-ok');
const assinatura = crypto.createHash('sha1').update(fs.readFileSync(dir('package-lock.json'))).digest('hex');
const atualizado = fs.existsSync(marca) && fs.readFileSync(marca, 'utf8') === assinatura;
if (atualizado) {
  ok('Componentes já instalados');
} else {
  const npm = acharNpm();
  const args = ['install', '--no-audit', '--no-fund', '--no-progress', '--loglevel=error'];
  const r = await comEspera('Baixando componentes (na primeira vez leva 1 a 2 minutos)...', () =>
    npm ? rodar(process.execPath, [npm, ...args]) : rodar(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, { shell: process.platform === 'win32' }));
  if (r.codigo !== 0) {
    erro('Não consegui baixar os componentes. Confira sua internet e tente de novo.');
    console.log(cinza(r.saida.trim().split('\n').slice(-8).map(l => '    ' + l).join('\n')) + '\n');
    process.exit(1);
  }
  fs.mkdirSync(dir('node_modules'), { recursive: true });
  fs.writeFileSync(marca, assinatura);
  ok('Componentes instalados');
}

// 3. Configuração e administrador
passo(3, TOTAL, 'Configurando o seu acesso');
const arquivoEnv = dir('.env');
const pedirNovaSenha = process.argv.includes('--nova-senha');
let senhaNova = null;

async function criarAdmin(email, nome) {
  const r = await rodar(process.execPath, ['--env-file-if-exists=.env', 'servidor/criar-admin.js', email, nome]);
  const senha = /Senha:\s+(\S+)/.exec(r.saida)?.[1];
  if (r.codigo !== 0 || !senha) {
    erro('Não consegui criar o administrador.');
    console.log(cinza(r.saida.trim().split('\n').map(l => '    ' + l).join('\n')) + '\n');
    process.exit(1);
  }
  return senha;
}

if (!fs.existsSync(arquivoEnv)) {
  console.log(`\n  Vamos criar o seu acesso de ${negrito('administrador')} (é só uma vez).\n`);
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  let email = '';
  while (!/^\S+@\S+\.\S+$/.test(email)) {
    email = (await terminal.question(`  ${roxo('›')} Seu e-mail: `)).trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) aviso('Esse e-mail não parece certo. Exemplo: nome@gmail.com');
  }
  const nome = (await terminal.question(`  ${roxo('›')} Seu nome (Enter para "Administrador"): `)).trim() || 'Administrador';
  terminal.close();
  fs.writeFileSync(arquivoEnv, [
    '# Criado automaticamente. Este arquivo nunca vai para o GitHub.',
    `ADMIN_EMAIL="${email}"`,
    'URL_LOGIN="http://localhost:3000/alunos.html"',
    '',
    '# Banco de dados: vazio = banco local automático (pasta .dados).',
    '# Para usar o Neon, cole aqui a connection string:',
    '# DATABASE_URL="postgresql://usuario:senha@host.neon.tech/neondb?sslmode=require"',
    '',
    '# E-mail (opcional): sem isso a senha dos alunos aparece na tela do admin.',
    '# SMTP_HOST=""',
    '# SMTP_PORT="465"',
    '# SMTP_USER=""',
    '# SMTP_PASS=""',
    '# EMAIL_REMETENTE=""',
    '',
  ].join('\n'));
  ok('Configuração criada');
  senhaNova = { email, senha: await comEspera('Criando o administrador...', () => criarAdmin(email, nome)) };
  ok('Administrador criado');
} else if (pedirNovaSenha) {
  const email = /^ADMIN_EMAIL="?([^"\n]+)"?/m.exec(fs.readFileSync(arquivoEnv, 'utf8'))?.[1];
  if (!email) { erro('ADMIN_EMAIL não encontrado no .env.'); process.exit(1); }
  senhaNova = { email, senha: await comEspera('Gerando nova senha...', () => criarAdmin(email, 'Administrador')) };
  ok('Nova senha gerada');
} else {
  ok('Configuração encontrada (.env)');
}

if (senhaNova) {
  caixa([
    `${verde(negrito('Seu acesso de administrador'))}`,
    '',
    `E-mail   ${negrito(senhaNova.email)}`,
    `Senha    ${amarelo(negrito(senhaNova.senha))}`,
    '',
    cinza('Anote a senha agora: ela só aparece desta vez.'),
    cinza('Esqueceu depois? Dois cliques em Nova-Senha-Mac ou'),
    cinza('Nova-Senha-Windows gera uma senha nova.'),
  ], { borda: verde });
}

// 4. Servidor
passo(4, TOTAL, 'Ligando o site');
process.loadEnvFile(arquivoEnv);
await import('./servidor/index.js');
const porta = process.env.PORT || 3000;
const endereco = `http://localhost:${porta}`;
for (let i = 0; i < 40; i++) {
  try { if ((await fetch(endereco)).ok) break; } catch { /* ainda subindo */ }
  await new Promise(r => setTimeout(r, 250));
}
const abrir = { darwin: ['open', [endereco]], win32: ['cmd', ['/c', 'start', '', endereco]] }[process.platform] ?? ['xdg-open', [endereco]];
if (!process.env.START_SMART_SEM_NAVEGADOR) spawn(abrir[0], abrir[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
