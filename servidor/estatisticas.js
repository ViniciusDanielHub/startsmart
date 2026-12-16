// Contagem anônima das regras de correção, só de quem consentiu.
// Guarda apenas mês, idioma, origem, regra e total: nunca a frase, o aluno ou o horário.
import { db } from './banco.js';
import { RULES, SPELLING } from '../Publicar/juju/rules.js';
import { LOCAL } from '../Publicar/juju/local.js';

// Lista fechada: o que o navegador mandar e não for uma regra conhecida é descartado.
const NOMES = {
  en: new Map([
    ...RULES.map(([padrao, , motivo]) => [padrao.source, motivo]),
    ...Object.entries(SPELLING).map(([errado, certo]) => [`orto:${errado}`, `Ortografia: ${errado} → ${certo}`]),
  ]),
};
for (const [lang, regras] of Object.entries(LOCAL)) {
  NOMES[lang] = new Map(regras.map(([padrao, , motivo]) => [padrao.source, motivo]));
}

async function somar(lang, origem, regra) {
  await db.query(
    `INSERT INTO ss_regras_uso (mes, lang, origem, regra) VALUES (to_char(now(), 'YYYY-MM'), $1, $2, $3)
     ON CONFLICT (mes, lang, origem, regra) DO UPDATE SET total = ss_regras_uso.total + 1`,
    [lang, origem, regra]);
}

export async function contarRegras(lang, regras) {
  await somar(lang, 'frases', 'total');
  const conhecidas = (Array.isArray(regras) ? regras.slice(0, 30) : []).filter(r => NOMES[lang]?.has(r));
  for (const regra of new Set(conhecidas)) await somar(lang, 'fixa', regra);
}

// O que o LanguageTool ainda achou depois das regras fixas: candidatas a regra nova.
export async function contarLanguageTool(lang, matches) {
  const ids = matches
    .filter(m => m.replacements?.length && !['style', 'typographical', 'whitespace', 'register'].includes(m.rule?.issueType))
    .map(m => m.rule?.id)
    .filter(id => /^[A-Za-z0-9_]{2,80}$/.test(id ?? ''));
  for (const id of new Set(ids)) await somar(lang, 'languagetool', id);
}

export async function resumo() {
  const { rows } = await db.query(
    `SELECT lang, origem, regra, SUM(total)::int AS total FROM ss_regras_uso
     GROUP BY lang, origem, regra ORDER BY total DESC, regra`);
  return rows.map(r => ({ ...r, nome: r.origem === 'fixa' ? NOMES[r.lang]?.get(r.regra) ?? r.regra : r.regra }));
}
