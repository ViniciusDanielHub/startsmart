#!/usr/bin/env node
// PATCH: diminui as pausas entre as frases da Juju.
//
// Antes, cada frase era uma fala separada, e cada fala nova pode ter uma pequena espera antes de começar
// (principalmente na voz do Google no Chrome, que vem da internet). Agora frases curtas seguidas são
// juntadas numa só fala (até 180 letras, o mesmo limite de antes, que protege contra o corte do Chrome).
// A primeira frase continua sozinha, para a Juju começar a falar sem atraso.
//
// Uso, na pasta do projeto startsmart:
//     node juntar-frases-voz.mjs
//     npm test
//
// Funciona no código original e também depois dos patches anteriores (fallback e remoção do Kokoro).
// Seguro: só grava se os trechos forem encontrados, guarda cópia em ".antes-juntar-frases",
// mantém CRLF/LF e pode ser rodado de novo sem estragar nada.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const RAIZ = process.argv[2] ?? process.cwd();
const JUJU = join("Publicar", "juju");
const BACKUP = join(RAIZ, ".antes-juntar-frases");
const VOZ = join(RAIZ, JUJU, "voz.js");

const TESTE_NOME = "voz-juntar.test.mjs";
const TESTE = `import { test, mock } from "node:test";
import assert from "node:assert/strict";

const element = () => {
  const found = new Map();
  return {
    dataset: {}, textContent: "", value: "", hidden: false, children: [{ setAttribute() { } }, { setAttribute() { } }],
    classList: { add() { }, remove() { } }, setAttribute() { }, append() { }, after() { },
    querySelector(s) { if (!found.has(s)) found.set(s, element()); return found.get(s); },
  };
};
const spoken = [], mics = [], made = [];
globalThis.window = globalThis;
globalThis.speechSynthesis = { getVoices: () => [], cancel() { }, speak: (u) => spoken.push(u) };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.document = {
  createElement: () => ({ content: {}, set innerHTML(_) { made.push(this.content.firstChild = element()); } }),
  addEventListener() { },
};
class Recognition {
  constructor() { mics.push(this); }
  start() { } abort() { }
  say(text) { this.onresult({ results: [Object.assign([{ transcript: text }], { isFinal: true })] }); }
}

const { setupVoice, splitSpeech, mergeSpeech } = await import("./voz.js");

test("a primeira frase fica sozinha e as seguintes são juntadas numa só fala", () => {
  const parts = splitSpeech("Hi there. How are you today? I am Juju. What is your name?");
  assert.deepEqual(mergeSpeech(parts), ["Hi there.", "How are you today? I am Juju. What is your name?"]);
  assert.deepEqual(mergeSpeech(["Great."]), ["Great."]);
  assert.deepEqual(mergeSpeech([]), []);
});

test("nenhuma fala passa de 180 letras e nenhuma palavra se perde", () => {
  const text = "Hello! " + "This is a fairly long sentence about my day. ".repeat(12) + "Bye?";
  const merged = mergeSpeech(splitSpeech(text));
  assert.ok(merged.length > 2);
  assert.ok(merged.every((p) => p.length <= 180), "cabe no limite que o Chrome aguenta");
  assert.equal(merged.join(" "), text);
  assert.equal(merged[0], "Hello!", "começa a falar logo");
});

test("modo de voz: uma resposta com várias frases sai em poucas falas", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const tutor = Object.assign(new EventTarget(), {
    shadowRoot: element(), choice: { lang: "en" }, busy: false, scroll() { }, reply: element(), send() { },
  });
  setupVoice(tutor, Recognition, { en: { speech: "en-US", name: "inglês" } });
  const [, tabs] = made;
  tabs.children[1].onclick(); // aba "Voz"
  spoken.length = 0; // descarta a fala vazia que libera o áudio no iPhone
  mics.at(-1).say("Hello there.");
  mock.timers.tick(700); // enviado: a Juju passa a "pensar"

  tutor.lastResult = { talk: ["Nice!", "I like pizza.", "Do you like it too?"], spoken: "Nice! I like pizza. Do you like it too?" };
  tutor.dispatchEvent(new Event("tutor-idle"));
  mock.timers.tick(100);
  spoken.at(-1).onend();
  assert.deepEqual(spoken.map((u) => u.text), ["Nice!", "I like pizza. Do you like it too?"]);
  mock.timers.reset();
});
`;

const TROCAS = [
  {
    de: `    return [...parts, rest];
  }).filter(Boolean);
}
`,
    para: `    return [...parts, rest];
  }).filter(Boolean);
}

// Junta frases curtas seguidas numa só fala (até "max" letras). Cada fala nova pode ter uma pequena espera
// antes de começar, principalmente nas vozes que vêm da internet (como a do Google no Chrome).
// A primeira frase fica sozinha para a Juju começar a falar logo.
export function mergeSpeech(parts, max = 180) {
  if (!parts.length) return [];
  const merged = [];
  for (const part of parts.slice(1)) {
    const last = merged.at(-1);
    if (last !== undefined && last.length + 1 + part.length <= max) merged[merged.length - 1] = last + " " + part;
    else merged.push(part);
  }
  return [parts[0], ...merged];
}
`,
  },
  {
    de: `    const parts = splitSpeech(text);
`,
    para: `    const parts = mergeSpeech(splitSpeech(text));
`,
  },
];

const sair = (mensagem) => { console.error(`\n✗ ${mensagem}\n`); process.exit(1); };
const contar = (texto, trecho) => texto.split(trecho).length - 1;

if (!existsSync(VOZ)) sair(`Não achei Publicar/juju/voz.js em ${RAIZ}.\n  Rode este comando dentro da pasta do projeto startsmart.`);

const original = readFileSync(VOZ, "utf8");
const crlf = original.includes("\r\n");
let texto = original.replace(/\r\n/g, "\n");
const jaTem = texto.includes("export function mergeSpeech");

if (!jaTem) {
  const problemas = [];
  TROCAS.forEach(({ de, para }, i) => {
    const vezes = contar(texto, de);
    if (vezes !== 1) problemas.push(`voz.js: trecho ${i + 1} encontrado ${vezes}x (precisa ser 1x)`);
    else texto = texto.replace(de, () => para); // função: "$" do texto novo não vira padrão especial
  });
  if (problemas.length) {
    sair(`O código do seu projeto está diferente do esperado. Nada foi alterado.\n  - ${problemas.join("\n  - ")}\n  Atualize com "git pull" (ou me mande o voz.js) e rode de novo.`);
  }
  const copia = join(BACKUP, JUJU, "voz.js");
  if (!existsSync(copia)) { mkdirSync(dirname(copia), { recursive: true }); copyFileSync(VOZ, copia); }
  writeFileSync(VOZ, crlf ? texto.replace(/\n/g, "\r\n") : texto);
  console.log("✓ voz.js: atualizado");
} else console.log("= voz.js: já tinha o patch");

const caminhoTeste = join(RAIZ, JUJU, TESTE_NOME);
if (existsSync(caminhoTeste)) console.log(`= ${TESTE_NOME}: já existe`);
else {
  writeFileSync(caminhoTeste, crlf ? TESTE.replace(/\n/g, "\r\n") : TESTE);
  console.log(`✓ ${TESTE_NOME}: criado`);
}

console.log(jaTem
  ? "\nNada a fazer: o patch já estava aplicado.\n"
  : `\nPronto. Agora rode:  npm test\nPara desfazer: copie de volta Publicar/juju/voz.js da pasta ".antes-juntar-frases" e apague ${TESTE_NOME}.\n`);
