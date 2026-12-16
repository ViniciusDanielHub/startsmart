import assert from "node:assert";
import { test } from "node:test";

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
const reply = (id) => worker.onmessage({ data: { id, samples: new Float32Array(2), rate: 24000, ms: 100 } });

const { prepareKokoro, speakKokoro, stopKokoro, warmKokoro, settleKokoro, kokoroReady, stats } = await import("./kokoro.js");

test("não adianta nada antes de o Kokoro estar pronto", () => {
  prepareKokoro();
  assert.equal(kokoroReady(), false);
  warmKokoro("Too early.");
  assert.equal(posted.length, 0);
  assert.equal(stats.cache.warmed, 0);
  worker.onmessage({ data: { type: "ready", device: "wasm", loadMs: 1, warmMs: 1 } });
  assert.equal(kokoroReady(), true);
});

test("adiantados saem marcados e os que ninguém vai falar são cancelados", () => {
  warmKokoro("A.");
  warmKokoro("B.");
  warmKokoro("A."); // repetida: não pede de novo
  assert.deepEqual(posted.map((m) => [m.text, m.warm]), [["A.", true], ["B.", true]]);
  assert.equal(stats.cache.warmed, 2);

  settleKokoro(["A."]); // o texto final só tem A
  const cancel = posted.find((m) => m.type === "cancel");
  assert.deepEqual(cancel.ids, [posted[1].id], "B sai da fila do worker");
  assert.ok(posted.some((m) => m.type === "promote" && m.id === posted[0].id), "A passa na frente");
  assert.equal(stats.cache.wasted, 1);
});

test("conta acertos e erros: adiantada falada é acerto, frase nova é erro", async () => {
  reply(posted[0].id); // A chega pronta
  assert.equal(await speakKokoro("A."), true);
  assert.deepEqual([stats.cache.hits, stats.cache.warmHits, stats.cache.misses], [1, 1, 0]);

  const p = speakKokoro("Z.");
  assert.equal(stats.cache.misses, 1);
  reply(posted.at(-1).id);
  assert.equal(await p, true);
  assert.deepEqual(stats.speech.map((r) => r.hit), [true, false]);
  stopKokoro();
});

test("um adiantado perdido que já foi gerado conta o tempo gasto à toa", async () => {
  warmKokoro("Gone.");
  const { id } = posted.at(-1);
  reply(id);
  settleKokoro([]);
  assert.equal(stats.cache.wasted, 2);
  assert.equal(stats.cache.wastedMs, 100);
});
