#!/usr/bin/env node
// PATCH: tira o Qwen3.5-0.8B da Juju.
//
// A fila fica:  qwen3.5-4b -> qwen3.5-2b -> llama-3.2-1b
// O Llama 1B passa a ser o mais leve (posição LIGHT = 2 em modelo.js), então o celular e o
// "modo leve" usam ele no lugar do 0.8B.
//
// Arquivos: Publicar/juju/modelo.js, Publicar/juju/worker.js, Publicar/juju/tutor.js (só um comentário).
// Uso (dentro da pasta StartSmart):  node aplicar-patch-sem-0-8b.mjs
// Faz backup (.antes-sem-0-8b) e desfaz tudo sozinho se algum arquivo quebrar a sintaxe.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const arquivos = {
  modelo: path.resolve("Publicar/juju/modelo.js"),
  worker: path.resolve("Publicar/juju/worker.js"),
  tutor: path.resolve("Publicar/juju/tutor.js"),
};
for (const f of Object.values(arquivos)) {
  if (!fs.existsSync(f)) {
    console.error(`Não achei ${path.relative(process.cwd(), f)}. Rode este arquivo de dentro da pasta StartSmart.`);
    process.exit(1);
  }
}

const originais = Object.fromEntries(Object.entries(arquivos).map(([k, f]) => [k, fs.readFileSync(f, "utf8")]));
const textos = { ...originais };
const relatorio = [];

function trocar(arq, nome, antes, depois) {
  if (!textos[arq].includes(antes) && textos[arq].includes(depois)) return relatorio.push(`  = ${nome}: já estava aplicado`);
  const vezes = textos[arq].split(antes).length - 1;
  if (vezes !== 1) throw new Error(`${nome}: o trecho esperado apareceu ${vezes} vez(es) em ${path.basename(arquivos[arq])} (precisa ser 1). Nada foi alterado.`);
  textos[arq] = textos[arq].replace(antes, () => depois);
  relatorio.push(`  + ${nome}: ok`);
}

try {
  trocar(
    "modelo", "lista de modelos (modelo.js)",
    'export const MODELS = ["qwen3.5-4b", "qwen3.5-2b", "qwen3.5-0.8b", "llama-3.2-1b"];',
    'export const MODELS = ["qwen3.5-4b", "qwen3.5-2b", "llama-3.2-1b"];'
  );
  trocar(
    "worker", "mapa de modelos (worker.js)",
    '  "qwen3.5-0.8b": "Qwen3.5-0.8B",\n',
    ""
  );
  trocar(
    "tutor", "comentário (tutor.js)",
    "do melhor ao 0.8B.",
    "do melhor ao Llama 1B."
  );
} catch (erro) {
  console.error("\nERRO: " + erro.message);
  process.exit(1);
}

const mudou = Object.keys(textos).filter((k) => textos[k] !== originais[k]);
if (!mudou.length) {
  console.log("Nada a fazer:\n" + relatorio.join("\n"));
  process.exit(0);
}

function desfazer() {
  for (const k of mudou) fs.writeFileSync(arquivos[k], originais[k]);
}

for (const k of mudou) {
  const backup = arquivos[k] + ".antes-sem-0-8b";
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, originais[k]);
  fs.writeFileSync(arquivos[k], textos[k]);
}
try {
  for (const k of mudou) execFileSync(process.execPath, ["--check", arquivos[k]], { stdio: "pipe" });
} catch (erro) {
  desfazer();
  console.error("A sintaxe quebrou, então desfiz tudo.\n" + (erro.stderr?.toString() ?? ""));
  process.exit(1);
}

console.log("Patch aplicado:\n" + relatorio.join("\n"));
console.log("\nBackups: *.antes-sem-0-8b ao lado de cada arquivo alterado.");
console.log("Agora recarregue a página da Juju com Cmd+Shift+R.");
