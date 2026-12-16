// Correção com o nosso próprio LanguageTool: o texto do aluno não vai para terceiros.
import { contarRegras, contarLanguageTool } from './estatisticas.js';

const BASE = (process.env.LANGUAGETOOL_URL || 'http://localhost:8010').replace(/\/+$/, '');
const IDIOMAS = { en: 'en-US', es: 'es', fr: 'fr', it: 'it' };
const POR_MINUTO = 30; // por aluno, para um só não ocupar o servidor
const usos = new Map();
let pausaAte = 0;
let ultimoAviso = 0;

const recusar = (res, status, segundos) => res.set('Retry-After', String(segundos)).status(status).json({ ok: false });

export async function corrigir(req, res) {
  const { text, lang, contar, regras } = req.body ?? {};
  if (typeof text !== 'string' || !text.trim() || text.length > 2000 || !Object.hasOwn(IDIOMAS, lang)) {
    return res.status(422).json({ ok: false });
  }

  const agora = Date.now();
  const recentes = (usos.get(req.usuario.id) ?? []).filter(t => t > agora - 60000);
  if (recentes.length >= POR_MINUTO) return recusar(res, 429, Math.ceil((recentes[0] + 60000 - agora) / 1000));
  usos.set(req.usuario.id, [...recentes, agora]);
  // Falha na contagem nunca atrapalha a correção.
  const tentar = promessa => promessa.catch(erro => console.warn(`Estatísticas: ${erro.message}`));
  if (contar === true) await tentar(contarRegras(lang, regras));
  if (agora < pausaAte) return recusar(res, 429, Math.ceil((pausaAte - agora) / 1000));

  try {
    const resposta = await fetch(`${BASE}/v2/check`, {
      method: 'POST',
      body: new URLSearchParams({ text, language: IDIOMAS[lang], motherTongue: 'pt-BR' }),
      signal: AbortSignal.timeout(3500), // o navegador desiste em 4 s
    });
    // Acontece se LANGUAGETOOL_URL apontar para um serviço com limite de uso.
    if (resposta.status === 429) {
      const segundos = Number(resposta.headers.get('retry-after')) || 60;
      pausaAte = Date.now() + segundos * 1000;
      console.warn(`LanguageTool recusou por excesso de requisições. Pausa de ${segundos} s.`);
      return recusar(res, 429, segundos);
    }
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const { matches } = await resposta.json();
    if (contar === true) await tentar(contarLanguageTool(lang, matches));
    res.json({ matches });
  } catch (erro) {
    // Avisa no terminal no máximo uma vez por minuto, sem registrar o texto do aluno.
    if (Date.now() - ultimoAviso > 60000) {
      ultimoAviso = Date.now();
      console.warn(`LanguageTool indisponível em ${BASE}: ${erro.message}`);
    }
    recusar(res, 503, 30);
  }
}
