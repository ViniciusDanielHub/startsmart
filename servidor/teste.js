import fs from 'node:fs';
import { enviarEmail } from './email.js';

const questoes = JSON.parse(fs.readFileSync(new URL('./questoes.json', import.meta.url)));
const areas = {
  'ingles-basico': 'Inglês Básico',
  'ingles-intermediario': 'Inglês Intermediário',
  'ingles-avancado': 'Inglês Avançado',
};
const envios = new Map();

export async function teste(req, res) {
  const { name, email, phone, path, answers } = req.body ?? {};
  const textos = [name, email, phone, path].every(v => typeof v === 'string');
  const digitos = textos ? phone.replace(/\D/g, '').length : 0;
  if (!textos
    || !/^[^\p{C}]{2,100}$/u.test(name.trim())
    || email.trim().length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    || !/^[+0-9 ()-]{8,28}$/.test(phone.trim()) || digitos < 8 || digitos > 15
    || !Object.hasOwn(areas, path)
    || !Array.isArray(answers) || answers.length !== questoes.length
    || !answers.every((a, i) => Number.isInteger(a) && a >= 0 && a < questoes[i][1].length)) {
    return res.status(422).json({ ok: false });
  }

  const agora = Date.now();
  const recentes = (envios.get(req.ip) ?? []).filter(t => t > agora - 900000);
  if (recentes.length >= 5) return res.status(429).json({ ok: false });

  const blocos = [0, 0, 0];
  const detalhes = questoes.map(([pergunta, opcoes, certa], i) => {
    if (answers[i] === certa) blocos[Math.floor(i / 6)]++;
    return `${i + 1}. ${pergunta}\nResposta: ${opcoes[answers[i]]}\nGabarito: ${opcoes[certa]}`;
  });
  const pontos = blocos[0] + blocos[1] + blocos[2];
  let nivel = blocos[0] < 4 ? 'Básico' : blocos[1] >= 4 && blocos[2] >= 4 ? 'Avançado' : 'Intermediário';
  if (blocos[1] < 3 && blocos[2] < 3) nivel = 'Básico';

  const enviado = await enviarEmail({
    para: 'adm.start.smart@usa.com',
    responderPara: email.trim(),
    assunto: 'Start Smart - Resultado do teste de ingles',
    texto: [
      'Start Smart | Teste de nivelamento', '',
      `Nome: ${name.trim()}`, `E-mail: ${email.trim()}`, `Telefone: ${phone.trim()}`,
      `Página de origem: ${areas[path]}`, '',
      `Pontuação: ${pontos}/${questoes.length}`,
      `Bloco básico: ${blocos[0]}/6`, `Bloco intermediário: ${blocos[1]}/6`, `Bloco avançado: ${blocos[2]}/6`,
      `Nível sugerido: ${nivel}`, '', 'Respostas', '', detalhes.join('\n\n'),
    ].join('\n'),
  });
  if (enviado) envios.set(req.ip, [...recentes, agora]);
  res.status(enviado ? 200 : 503).json({ ok: enviado, score: pontos });
}
