#!/usr/bin/env node
// PATCH: a Juju desce de modelo (4B -> 2B -> 0.8B -> ...) mais rápido quando o download trava ou é lento.
//
// O que muda em Publicar/juju/tutor.js:
//  1. choose(): apaga o código morto depois do "return indicePadrao();" (nunca era executado).
//  2. Download parado em 0% por mais de 90 s agora também troca por um modelo menor
//     (antes a regra exigia percent > 0, então nunca valia quando o Hugging Face não respondia).
//  3. MAX_DOWNLOAD: 15 min -> 5 min (estimativa de tempo total acima disso troca de modelo).
//  4. LOAD_TIMEOUT: 5 min -> 3 min sem nenhum sinal do carregamento.
//  5. A troca por "internet lenta" pode acontecer mais de uma vez (4B -> 2B -> 0.8B), parando no mais leve.
//
// Uso (dentro da pasta StartSmart):  node aplicar-patch-modelo-lento.mjs
// Faz backup em tutor.js.antes-patch-lento e desfaz sozinho se a sintaxe quebrar.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const arquivo = path.resolve("Publicar/juju/tutor.js");
if (!fs.existsSync(arquivo)) {
  console.error("Não achei Publicar/juju/tutor.js. Rode este arquivo de dentro da pasta StartSmart.");
  process.exit(1);
}

const original = fs.readFileSync(arquivo, "utf8");
let texto = original;
const relatorio = [];

function trocar(nome, antes, depois) {
  if (texto.includes(depois)) return relatorio.push(`  = ${nome}: já estava aplicado`);
  const vezes = texto.split(antes).length - 1;
  if (vezes !== 1) throw new Error(`${nome}: o trecho esperado apareceu ${vezes} vez(es) (precisa ser 1). Nada foi alterado.`);
  texto = texto.replace(antes, () => depois);
  relatorio.push(`  + ${nome}: ok`);
}

try {
  // 1. choose(): só o que vale
  const inicio = texto.indexOf("async function choose() {");
  if (inicio < 0) throw new Error("choose(): função não encontrada. Nada foi alterado.");
  const fim = texto.indexOf("\n}\n", inicio) + 3;
  const atual = texto.slice(inicio, fim);
  if (atual.includes("const cached")) {
    const nova =
      "async function choose() {\n" +
      "  // Celular: modelo leve. Computador: o 2B, que carrega bem mais rápido que o 4B.\n" +
      "  // Se não rodar ou baixar devagar, a fila montada em pick() desce para o próximo.\n" +
      "  return indicePadrao();\n" +
      "}\n";
    texto = texto.slice(0, inicio) + nova + texto.slice(fim);
    relatorio.push("  + choose(): código morto removido");
  } else {
    relatorio.push("  = choose(): já estava limpo");
  }

  // 3 e 4. limites
  trocar("MAX_DOWNLOAD 5 min", "const MAX_DOWNLOAD = 15 * 60;", "const MAX_DOWNLOAD = 5 * 60;");
  trocar("LOAD_TIMEOUT 3 min", "const LOAD_TIMEOUT = 5 * 60_000;", "const LOAD_TIMEOUT = 3 * 60_000;");

  // 2. regra de download lento que também vale com 0%
  trocar(
    "download parado em 0%",
    "if (!this.sped && !this.memory && this.step < LIGHT && seconds > 60 && percent > 0 && (seconds * (100 - percent)) / percent > MAX_DOWNLOAD) {",
    "const devagar = percent > 0 ? (seconds * (100 - percent)) / percent > MAX_DOWNLOAD : seconds > 90; // 0% depois de 90 s: parado\n" +
    "      if (!this.sped && !this.memory && this.step < LIGHT && seconds > 60 && devagar) {"
  );

  // 5. pode descer mais de uma vez (o limite continua sendo step < LIGHT)
  trocar(
    "descer mais de uma vez",
    /this\.sped = true;(\r?\n\s*)this\.step \+= 1;/.exec(texto)?.[0] ?? "@@nao-achado@@",
    "this.step += 1; // sem travar em um só salto: se o próximo também for lento, desce de novo (para no mais leve)"
  );
} catch (erro) {
  console.error("\nERRO: " + erro.message);
  process.exit(1);
}

if (texto === original) {
  console.log("Nada a fazer:\n" + relatorio.join("\n"));
  process.exit(0);
}

const backup = arquivo + ".antes-patch-lento";
if (!fs.existsSync(backup)) fs.writeFileSync(backup, original);
fs.writeFileSync(arquivo, texto);

try {
  execFileSync(process.execPath, ["--check", arquivo], { stdio: "pipe" });
} catch (erro) {
  fs.writeFileSync(arquivo, original);
  console.error("A sintaxe quebrou, então desfiz tudo.\n" + (erro.stderr?.toString() ?? ""));
  process.exit(1);
}

console.log("Patch aplicado em Publicar/juju/tutor.js:\n" + relatorio.join("\n"));
console.log("\nBackup: " + path.relative(process.cwd(), backup));
console.log("Agora recarregue a página da Juju com Cmd+Shift+R.");
