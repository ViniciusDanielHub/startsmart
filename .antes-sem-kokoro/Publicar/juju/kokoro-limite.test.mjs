import assert from "node:assert";
import { test, mock } from "node:test";

const posted = [];
let worker;
globalThis.Worker = class { constructor() { worker = this; } postMessage(m) { posted.push(m); } terminate() { } };
globalThis.AudioContext = class {
  state = "running"; destination = {}; resume() { return Promise.resolve(); }
  createBuffer() { return { copyToChannel() { } }; }
  createBufferSource() { const s = { connect() { }, start() { setTimeout(() => s.onended?.(), 1); }, stop() { } }; return s; }
};
globalThis.location = { origin: "http://x", search: "" };
globalThis.console.info = () => { };
const send = (data) => worker.onmessage({ data });
const idOf = (text) => posted.filter((m) => m.text === text).at(-1).id;

const { prepareKokoro, speakKokoro, kokoroReady, stats } = await import("./kokoro.js");

test("só desiste do Kokoro depois de dois estouros seguidos; uma fala boa zera a contagem", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  prepareKokoro();
  send({ type: "ready", device: "wasm", loadMs: 1, warmMs: 1 });

  // 1) Na fila: os 12 s não contam enquanto o worker não começou. Estoura só aos 30 s.
  let p = speakKokoro("A.");
  mock.timers.tick(29999);
  send({ type: "started", id: idOf("A.") }); // começou a gerar: o relógio recomeça
  mock.timers.tick(11999);
  assert.equal(stats.timeouts, 0, "tempo de fila não conta como geração lenta");
  mock.timers.tick(1);
  assert.equal(await p, false, "estourou: esta frase cai para a voz do navegador");
  assert.equal(stats.timeouts, 1);
  assert.equal(kokoroReady(), true, "um estouro não desliga o Kokoro");

  // 2) Uma frase falada com sucesso zera a contagem.
  p = speakKokoro("B.");
  send({ type: "started", id: idOf("B.") });
  send({ id: idOf("B."), samples: new Float32Array(2), rate: 24000, ms: 50 });
  await Promise.resolve();
  mock.timers.tick(1); // fim do áudio
  assert.equal(await p, true);

  // 3) Novo estouro: é o primeiro de novo, então continua valendo.
  p = speakKokoro("C.");
  send({ type: "started", id: idOf("C.") });
  mock.timers.tick(12000);
  assert.equal(await p, false);
  assert.equal(kokoroReady(), true, "estouro depois de uma fala boa não acumula com o primeiro");

  // 4) Dois seguidos: aí sim desiste desta visita.
  p = speakKokoro("D.");
  send({ type: "started", id: idOf("D.") });
  mock.timers.tick(12000);
  assert.equal(await p, false);
  assert.equal(kokoroReady(), false);
  assert.equal(speakKokoro("E."), null, "daqui em diante, só a voz do navegador");
  assert.equal(stats.timeouts, 3);
  mock.timers.reset();
});

test("estouro na fila tira o pedido do worker para não atrasar o próximo", async () => {
  // módulo novo: o anterior já desistiu
  const again = await import("./kokoro.js?de-novo");
  mock.timers.enable({ apis: ["setTimeout"] });
  posted.length = 0;
  again.prepareKokoro();
  send({ type: "ready", device: "wasm", loadMs: 1, warmMs: 1 });
  const p = again.speakKokoro("F.");
  const id = idOf("F.");
  mock.timers.tick(30000);
  assert.equal(await p, false);
  assert.deepEqual(posted.find((m) => m.type === "cancel")?.ids, [id]);
  mock.timers.reset();
});
