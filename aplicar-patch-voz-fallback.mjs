#!/usr/bin/env node
// PATCH: se o Kokoro falhar, a Juju cai NA HORA para a voz do navegador (a do Google, no Chrome),
// em vez de ficar muda ou travada.
//
// Uso, na pasta do projeto startsmart:
//     node aplicar-patch-voz-fallback.mjs
//     npm test
//
// O que ele faz:
//   - Publicar/juju/kokoro.js : se o áudio não toca, o contexto de áudio não abre ou o pedido ao worker
//                               falha, devolve "use a voz do navegador" na hora (antes a fala ficava muda).
//   - Publicar/juju/voz.js    : no modo de voz, qualquer erro do Kokoro cai para a voz do navegador.
//   - Publicar/juju/tutor.js  : o botão "Ouvir" também.
//   - Publicar/juju/kokoro-fallback.test.mjs : testes novos (arquivo novo).
//
// Seguro: só grava se TODOS os trechos forem encontrados, guarda uma cópia "*.antes-fallback-voz" de cada
// arquivo alterado, mantém o CRLF/LF do arquivo e pode ser rodado de novo sem estragar nada.

import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = process.argv[2] ?? process.cwd();
const JUJU = join(RAIZ, "Publicar", "juju");

const ARQUIVOS = [
  {
    nome: "kokoro.js",
    jaAplicado: "worker.onmessageerror = fail;",
    trocas: [
      {
        de: `function fail() {
  broken = true;`,
        para: `function fail() {
  if (!broken) console.info("[kokoro] indisponível nesta visita: usando a voz do navegador.");
  broken = true;`,
      },
      {
        de: `  context ??= new AudioContext();
  context.resume().catch(() => { });
  if (worker) return;`,
        para: `  try {
    context ??= new AudioContext();
    context.resume().catch(() => { });
  } catch { return fail(); } // sem áudio neste aparelho: segue só com a voz do navegador
  if (worker) return;`,
      },
      {
        de: `  worker.onerror = fail;
  worker.onmessage`,
        para: `  worker.onerror = fail;
  worker.onmessageerror = fail;
  worker.onmessage`,
      },
      {
        de: `  if (context.state !== "running") return job.done(false); // áudio bloqueado
  // "wait" é o quanto o aluno esperou pelo áudio depois que a voz.js pediu a fala.
  stats.speech.push({ device: device ?? stats.device, chars: job.chars, hit: job.hit, gen: ms, wait: Math.round(performance.now() - job.t0), secs: +(samples.length / rate).toFixed(2) });
  const buffer = context.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.onended = () => job.done(true);
  strikes = 0; // falou com a voz neural: o aparelho dá conta
  source.start();
  job.onstart?.({ hit: job.hit }); // o som começou a tocar
}`,
        para: `  if (context.state !== "running") return job.done(false); // áudio bloqueado
  try {
    const buffer = context.createBuffer(1, samples.length, rate);
    buffer.copyToChannel(samples, 0);
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => job.done(true);
    source.start();
  } catch (error) {
    // O áudio não tocou (trecho vazio, contexto fechado...). O relógio deste trecho já foi desligado acima:
    // sem este "catch" a Juju ficava muda para sempre. Cai na hora para a voz do navegador.
    console.info("[kokoro] não consegui tocar o áudio; voz do navegador neste trecho:", error);
    if (source) source.onended = null;
    source = null;
    if (++strikes >= MAX_STRIKES) return fail(); // falhou de novo: este aparelho não toca o áudio do Kokoro
    return job.done(false);
  }
  // "wait" é o quanto o aluno esperou pelo áudio depois que a voz.js pediu a fala.
  stats.speech.push({ device: device ?? stats.device, chars: job.chars, hit: job.hit, gen: ms, wait: Math.round(performance.now() - job.t0), secs: +(samples.length / rate).toFixed(2) });
  strikes = 0; // falou com a voz neural: o aparelho dá conta
  job.onstart?.({ hit: job.hit }); // o som começou a tocar
}`,
      },
      {
        de: `    worker.postMessage({ id, text, warm });
  }
  return item;`,
        para: `    try { worker.postMessage({ id, text, warm }); } catch (error) {
      made.delete(text); // pedido que não saiu não pode ficar na lista esperando para sempre
      waiting.delete(id);
      throw error;
    }
  }
  return item;`,
      },
      {
        de: `    const item = request(text);
    // O relógio só corre de verdade depois que o worker começa a gerar este trecho.
    const arm = (ms) => { clearTimeout(job.timer); job.timer = setTimeout(() => slow(job, item, text), ms); };
    item.onstart = () => { if (current === job) arm(LIMIT); };
    arm(item.started || item.finished ? LIMIT : QUEUE_LIMIT);
    item.ready.then((data) => {
      if (made.get(text) === item) made.delete(text);
      waiting.delete(item.id);
      play(job, data);
    });
    if (next) request(next);
  });`,
        para: `    try {
      const item = request(text);
      // O relógio só corre de verdade depois que o worker começa a gerar este trecho.
      const arm = (ms) => { clearTimeout(job.timer); job.timer = setTimeout(() => slow(job, item, text), ms); };
      item.onstart = () => { if (current === job) arm(LIMIT); };
      arm(item.started || item.finished ? LIMIT : QUEUE_LIMIT);
      item.ready.then((data) => {
        if (made.get(text) === item) made.delete(text);
        waiting.delete(item.id);
        play(job, data);
      });
      if (next) request(next);
    } catch (error) {
      console.info("[kokoro] não consegui pedir o áudio; voz do navegador neste trecho:", error);
      job.done(false);
    }
  });`,
      },
    ],
  },
  {
    nome: "voz.js",
    jaAplicado: "[voz] Kokoro falhou",
    trocas: [
      {
        de: `      const neural = lang.startsWith("en") ? speakKokoro(part, parts[0], (info) => mark("audio-inicio", { voz: "Kokoro", hit: info.hit })) : null;
      if (!neural) return browser(part);
      neural.then((ok) => {
        if (mine !== turn) return;
        if (ok) next(); else browser(part);
      });
    };`,
        para: `      let neural = null;
      try {
        neural = lang.startsWith("en") ? speakKokoro(part, parts[0], (info) => mark("audio-inicio", { voz: "Kokoro", hit: info.hit })) : null;
      } catch (error) {
        console.info("[voz] Kokoro falhou; usando a voz do navegador:", error); // a Juju nunca fica muda
      }
      if (!neural) return browser(part);
      neural.then((ok) => {
        if (mine !== turn) return;
        if (ok) next(); else browser(part);
      }, () => { if (mine === turn) browser(part); });
    };`,
      },
    ],
  },
  {
    nome: "tutor.js",
    jaAplicado: "[tutor] Kokoro falhou",
    trocas: [
      {
        de: `  if (lang.startsWith("en")) {
    prepareKokoro(); // na primeira vez baixa o modelo e usa a voz do navegador
    if (await speakKokoro(english)) return;
  }`,
        para: `  if (lang.startsWith("en")) {
    try {
      prepareKokoro(); // na primeira vez baixa o modelo e usa a voz do navegador
      if (await speakKokoro(english)) return;
    } catch (error) {
      console.info("[tutor] Kokoro falhou; usando a voz do navegador:", error); // cai para a voz do navegador abaixo
    }
  }`,
      },
    ],
  },
];

const TESTE_NOME = "kokoro-fallback.test.mjs";
const TESTE = `// Se o Kokoro falhar de qualquer jeito, a Juju cai NA HORA para a voz do navegador (a do Google, no Chrome)
// em vez de ficar muda.
import { test, mock } from "node:test";
import assert from "node:assert/strict";

const posted = [], mics = [], spoken = [];
let worker, audio = {};
globalThis.window = globalThis;
globalThis.Worker = class { constructor() { worker = this; } postMessage(m) { audio.post?.(m); posted.push(m); } terminate() { } };
globalThis.AudioContext = class {
  constructor() { audio.construct?.(); }
  state = "running"; destination = {}; resume() { return Promise.resolve(); }
  createBuffer() { audio.buffer?.(); return { copyToChannel() { } }; }
  createBufferSource() { const s = { connect() { }, start() { setTimeout(() => s.onended?.(), 1); }, stop() { } }; return s; }
};
globalThis.location = { origin: "http://x", search: "" };
globalThis.console.info = () => { };
globalThis.speechSynthesis = { getVoices: () => [], cancel() { }, speak: (u) => spoken.push(u) };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };

const ready = () => worker.onmessage({ data: { type: "ready", device: "wasm", loadMs: 1, warmMs: 1 } });
const answer = (text, samples = new Float32Array(2)) => {
  const { id } = posted.filter((m) => m.text === text).at(-1);
  worker.onmessage({ data: { type: "started", id } });
  worker.onmessage({ data: { id, samples, rate: 24000, ms: 5 } });
};
// Se o fallback quebrar, a promessa nunca resolve: aqui isso vira falha do teste, não um teste pendurado.
const within = (promise, ms = 300) => {
  let timer;
  return Promise.race([promise, new Promise((resolve) => { timer = setTimeout(() => resolve("travou"), ms); })])
    .finally(() => clearTimeout(timer));
};
let n = 0;
const fresh = () => import("./kokoro.js?fallback-" + ++n); // o módulo guarda estado: um novo por teste

test("áudio que não toca cai na hora para a voz do navegador; no segundo erro seguido desiste do Kokoro", async () => {
  const k = await fresh();
  audio = { buffer() { throw new Error("buffer vazio"); } };
  k.prepareKokoro();
  ready();

  let p = k.speakKokoro("A.");
  answer("A.");
  assert.equal(await within(p), false, "não pode ficar mudo esperando o relógio");
  assert.equal(k.kokoroReady(), true, "um erro isolado não desliga o Kokoro");

  p = k.speakKokoro("B.");
  answer("B.");
  assert.equal(await within(p), false);
  assert.equal(k.kokoroReady(), false, "dois erros seguidos: só a voz do navegador daqui em diante");
  assert.equal(k.speakKokoro("C."), null);
  assert.equal(k.stats.speech.length, 0, "só fala que tocou entra nas medições");
});

test("sem AudioContext utilizável, o Kokoro fica desligado sem derrubar o modo de voz", async () => {
  const k = await fresh();
  audio = { construct() { throw new Error("sem áudio"); } };
  assert.doesNotThrow(() => k.prepareKokoro());
  assert.equal(k.kokoroReady(), false);
  assert.equal(k.speakKokoro("A."), null, "quem chamou usa a voz do navegador");
});

test("pedido que não chega ao worker cai para a voz do navegador e não deixa nada pendurado", async () => {
  const k = await fresh();
  audio = {};
  k.prepareKokoro();
  ready();
  audio = { post(m) { if (m.text) throw new Error("falhou ao enviar"); } };
  assert.equal(await within(k.speakKokoro("A.")), false);
  audio = {};
  const p = k.speakKokoro("A."); // a mesma frase pode ser pedida de novo
  answer("A.");
  assert.equal(await within(p), true, "o pedido que falhou não ficou na lista esperando");
});

// Mesma coisa, agora pelo modo de voz completo: a resposta tem que sair no navegador.
const element = () => {
  const found = new Map();
  return {
    dataset: {}, textContent: "", value: "", hidden: false, children: [{ setAttribute() { } }, { setAttribute() { } }],
    classList: { add() { }, remove() { } }, setAttribute() { }, append() { }, after() { },
    querySelector(s) { if (!found.has(s)) found.set(s, element()); return found.get(s); },
  };
};
const made = [];
globalThis.document = {
  createElement: () => ({ content: {}, set innerHTML(_) { made.push(this.content.firstChild = element()); } }),
  addEventListener() { },
};
class Recognition {
  constructor() { mics.push(this); }
  start() { } abort() { }
  say(text) { this.onresult({ results: [Object.assign([{ transcript: text }], { isFinal: true })] }); }
}

test("modo de voz: se o Kokoro falhar ao falar, a resposta sai na voz do navegador", async () => {
  // O mesmo módulo que o voz.js usa: se ele ficar pronto e falhar, a Juju precisa continuar falando.
  const { prepareKokoro, kokoroReady } = await import("./kokoro.js");
  const { setupVoice } = await import("./voz.js");
  audio = {};
  prepareKokoro();
  ready();
  assert.equal(kokoroReady(), true);
  audio = { post(m) { if (m.text) throw new Error("falhou ao enviar"); } };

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

  tutor.lastResult = { talk: ["Great."], spoken: "Great." };
  tutor.dispatchEvent(new Event("tutor-idle"));
  mock.timers.tick(100); // começa a falar: o Kokoro falha ao pedir o áudio
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(spoken.map((u) => u.text), ["Great."], "caiu para a voz do navegador");
  mock.timers.reset();
});
`;

const sair = (mensagem) => { console.error(`\n✗ ${mensagem}\n`); process.exit(1); };
const contar = (texto, trecho) => texto.split(trecho).length - 1;

if (!ARQUIVOS.every((a) => existsSync(join(JUJU, a.nome)))) {
  sair(`Não achei Publicar/juju/kokoro.js, voz.js e tutor.js em ${RAIZ}.\n  Rode este comando dentro da pasta do projeto startsmart.`);
}

// 1) Calcula tudo na memória. Se qualquer trecho não bater, não grava nada.
const planos = [];
const problemas = [];
for (const arquivo of ARQUIVOS) {
  const caminho = join(JUJU, arquivo.nome);
  const original = readFileSync(caminho, "utf8");
  const crlf = original.includes("\r\n");
  let texto = original.replace(/\r\n/g, "\n");
  if (texto.includes(arquivo.jaAplicado)) { planos.push({ ...arquivo, caminho, pular: true }); continue; }
  arquivo.trocas.forEach(({ de, para }, i) => {
    const vezes = contar(texto, de);
    if (vezes !== 1) problemas.push(`${arquivo.nome}: trecho ${i + 1} encontrado ${vezes}x (precisa ser 1x)`);
    else texto = texto.replace(de, () => para); // função: o "$" do texto novo não vira padrão especial
  });
  planos.push({ ...arquivo, caminho, crlf, texto });
}
if (problemas.length) {
  sair(`O código do seu projeto está diferente do esperado. Nada foi alterado.\n  - ${problemas.join("\n  - ")}\n  Atualize com "git pull" (ou me mande os arquivos) e rode de novo.`);
}

// 2) Grava, guardando uma cópia de cada arquivo alterado.
let alterados = 0;
for (const plano of planos) {
  if (plano.pular) { console.log(`= ${plano.nome}: já tinha o patch`); continue; }
  const copia = `${plano.caminho}.antes-fallback-voz`;
  if (!existsSync(copia)) copyFileSync(plano.caminho, copia);
  writeFileSync(plano.caminho, plano.crlf ? plano.texto.replace(/\n/g, "\r\n") : plano.texto);
  console.log(`✓ ${plano.nome}: atualizado`);
  alterados++;
}

const caminhoTeste = join(JUJU, TESTE_NOME);
if (existsSync(caminhoTeste)) console.log(`= ${TESTE_NOME}: já existe`);
else {
  const crlf = planos.some((p) => p.crlf);
  writeFileSync(caminhoTeste, crlf ? TESTE.replace(/\n/g, "\r\n") : TESTE);
  console.log(`✓ ${TESTE_NOME}: criado`);
  alterados++;
}

console.log(alterados
  ? `\nPronto. Agora rode:  npm test\nPara desfazer: copie de volta os arquivos "*.antes-fallback-voz" (ou use "git checkout -- Publicar/juju") e apague ${TESTE_NOME}.\n`
  : "\nNada a fazer: o patch já estava aplicado.\n");
