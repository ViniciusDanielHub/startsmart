// Se o Kokoro falhar de qualquer jeito, a Juju cai NA HORA para a voz do navegador (a do Google, no Chrome)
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
