import assert from "node:assert";
import { test } from "node:test";

const workers = [];
globalThis.Worker = class { constructor(url) { this.url = String(url); workers.push(this); } postMessage() { } terminate() { } };
globalThis.AudioContext = class {
  state = "running"; destination = {}; resume() { return Promise.resolve(); }
  createBuffer() { return { copyToChannel() { } }; }
  createBufferSource() { const s = { connect() { }, start() { setTimeout(() => s.onended?.(), 1); }, stop() { } }; return s; }
};
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
globalThis.location = { origin: "http://x", search: "" };
globalThis.console.info = () => { };

const { kokoroDevice, prepareKokoro, speakKokoro, stopKokoro, stats } = await import("./kokoro.js");

test("padrão é a CPU (wasm): o worker não recebe ?device", () => {
  assert.equal(kokoroDevice(), "wasm");
  prepareKokoro();
  assert.ok(!workers.at(-1).url.includes("device="));
});

test("?kokoro=webgpu na página liga o teste na GPU e a escolha fica guardada", () => {
  location.search = "?kokoro=webgpu";
  assert.equal(kokoroDevice(), "webgpu");
  location.search = "";
  assert.equal(kokoroDevice(), "webgpu", "continua depois de recarregar sem o parâmetro");
  location.search = "?kokoro=wasm";
  assert.equal(kokoroDevice(), "wasm", "?kokoro=wasm volta ao padrão");
  location.search = "?kokoro=banana";
  assert.equal(kokoroDevice(), "wasm", "valor desconhecido é ignorado");
});

test("registra os tempos: carga, primeira geração e a espera de cada fala", async () => {
  const w = workers.at(-1);
  w.onmessage({ data: { type: "ready", device: "webgpu", loadMs: 900, warmMs: 400 } });
  assert.deepEqual([stats.device, stats.loadMs, stats.warmMs], ["webgpu", 900, 400]);
  const p = speakKokoro("Hello there.");
  w.onmessage({ data: { id: 1, samples: new Float32Array(24000), rate: 24000, ms: 350, device: "webgpu" } });
  assert.equal(await p, true);
  const [row] = stats.speech;
  assert.equal(row.device, "webgpu");
  assert.equal(row.gen, 350);
  assert.equal(row.secs, 1);
  assert.ok(row.wait >= 0);
  stopKokoro();
});
