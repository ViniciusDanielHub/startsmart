// Conjunto de referência ("golden set"): frases de alunos com a correção esperada.
// Serve para medir a qualidade das correções e evitar regressões a cada mudança em rules.js, local.js ou idioma.js.
//
//   npm run golden            mostra o relatório (acerto por categoria e o que falhou)
//   npm test                  o golden.test.mjs falha se algo que funcionava deixar de funcionar
//
// Para acrescentar um caso, inclua uma linha em golden.json:
//   { "id": "en-101", "lang": "en", "tipo": "erro", "cat": "verbos", "aluno": "...", "esperado": "...", "status": "ok" }
//   tipo "erro"    : a frase do aluno tem erro; "esperado" é a correção exata.
//   tipo "certa"   : a frase está certa; "esperado" é igual a "aluno" e nada pode mudar.
//   tipo "idioma"  : "esperado" é true se o aluno escreveu em português, false se não.
//   status "ok"    : o pipeline atual acerta e não pode piorar.
//   status "lacuna": o pipeline ainda não acerta (explique em "nota"). Quando passar a acertar, o teste
//                    avisa para trocar para "ok", assim a melhora também fica protegida.
// Quando um aluno relatar uma "correção" errada, acrescente a frase aqui como "certa".
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { applyRules } from "./rules.js";
import { applyLocal } from "./local.js";
import { writtenInPortuguese } from "./idioma.js";

export const CASOS = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8"));

// A parte do pipeline que roda sem rede nem modelo: regras fixas e detector de idioma.
// O Harper (grammar.js) e a IA dependem de navegador/WebGPU; para medi-los, passe outro "corrigir" a avaliar().
export const corrigirPadrao = ({ lang, tipo, aluno }) => {
  if (tipo === "idioma") return { obtido: writtenInPortuguese(aluno, lang), motivos: [] };
  const { fixed, reasons } = lang === "en" ? applyRules(aluno) : applyLocal(aluno, lang);
  return { obtido: fixed, motivos: reasons };
};

export function avaliar(casos = CASOS, corrigir = corrigirPadrao) {
  return casos.map((caso) => {
    const { obtido, motivos } = corrigir(caso);
    const passou = obtido === caso.esperado;
    // "mexeu errado": alterou a frase, mas não chegou na correção esperada (pior que não corrigir).
    const mexeuErrado = caso.tipo !== "idioma" && !passou && obtido !== caso.aluno;
    return { ...caso, obtido, motivos, passou, mexeuErrado };
  });
}

const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(0)}%` : "-");

export function relatorio(resultados) {
  const linhas = [];
  const por = (filtro) => resultados.filter(filtro);
  const erros = por((r) => r.tipo === "erro");
  const certas = por((r) => r.tipo === "certa");
  const idioma = por((r) => r.tipo === "idioma");
  const ok = (lista) => lista.filter((r) => r.passou).length;

  linhas.push(`Frases avaliadas: ${resultados.length}`);
  linhas.push(`Erros corrigidos como esperado:  ${ok(erros)}/${erros.length} (${pct(ok(erros), erros.length)})`);
  linhas.push(`Frases certas intactas:          ${ok(certas)}/${certas.length} (${pct(ok(certas), certas.length)})  <- precisa ser 100%`);
  linhas.push(`Idioma detectado corretamente:   ${ok(idioma)}/${idioma.length} (${pct(ok(idioma), idioma.length)})`);
  linhas.push(`Correções erradas (mexeu e errou): ${erros.filter((r) => r.mexeuErrado).length}`);

  linhas.push("", "Erros corrigidos por categoria:");
  for (const cat of [...new Set(erros.map((r) => r.cat))]) {
    const lista = erros.filter((r) => r.cat === cat);
    linhas.push(`  ${cat.padEnd(18)} ${String(ok(lista)).padStart(2)}/${String(lista.length).padEnd(2)} ${pct(ok(lista), lista.length)}`);
  }

  const falhas = resultados.filter((r) => !r.passou);
  if (falhas.length) {
    linhas.push("", "Não passam hoje:");
    for (const r of falhas) {
      const marca = r.status === "lacuna" ? "lacuna" : "REGRESSÃO";
      linhas.push(`  [${marca}] ${r.id} ${JSON.stringify(r.aluno)}`);
      linhas.push(`      esperado: ${JSON.stringify(r.esperado)}`);
      linhas.push(`      obtido:   ${JSON.stringify(r.obtido)}${r.nota ? `\n      nota:     ${r.nota}` : ""}`);
    }
  }
  return linhas.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const resultados = avaliar();
  console.log(relatorio(resultados));
  if (resultados.some((r) => !r.passou && r.status === "ok")) process.exitCode = 1;
}
