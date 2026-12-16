// Mensagens bonitas no terminal. Só usa recursos do próprio Node (funciona antes do npm install).
const cor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = codigo => texto => (cor ? `\x1b[${codigo}m${texto}\x1b[0m` : String(texto));
export const vermelho = c('38;5;203');
export const roxo = c('38;5;141');
export const verde = c('38;5;114');
export const amarelo = c('38;5;221');
export const cinza = c('38;5;245');
export const negrito = c('1');
export const link = c('1;4;38;5;111');

const semCor = texto => String(texto).replace(/\x1b\[[0-9;]*m/g, '');
export const largura = texto => [...semCor(texto)].length;

export function caixa(linhas, { borda = vermelho, minimo = 56 } = {}) {
  const w = Math.max(minimo, ...linhas.map(largura)) + 4;
  const pad = l => `${l}${' '.repeat(w - 4 - largura(l))}`;
  console.log(`\n  ${borda('╭' + '─'.repeat(w - 2) + '╮')}`);
  for (const l of linhas) console.log(`  ${borda('│')} ${pad(l)} ${borda('│')}`);
  console.log(`  ${borda('╰' + '─'.repeat(w - 2) + '╯')}\n`);
}

export function cabecalho(subtitulo) {
  console.log(`\n  ${vermelho(negrito('Start'))} ${roxo(negrito('Smart'))}  ${cinza('· ' + subtitulo)}`);
}

export const ok = texto => console.log(`  ${verde('✓')} ${texto}`);
export const aviso = texto => console.log(`  ${amarelo('!')} ${texto}`);
export const erro = texto => console.log(`  ${vermelho('✗')} ${texto}`);
export const passo = (n, total, texto) => console.log(`\n  ${roxo(`[${n}/${total}]`)} ${negrito(texto)}`);

export async function comEspera(texto, tarefa) {
  if (!process.stdout.isTTY) { console.log(`  … ${texto}`); return tarefa(); }
  const quadros = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  let i = 0;
  const timer = setInterval(() => process.stdout.write(`\r  ${roxo(quadros[i++ % quadros.length])} ${texto}`), 90);
  try { return await tarefa(); } finally { clearInterval(timer); process.stdout.write('\r\x1b[2K'); }
}
