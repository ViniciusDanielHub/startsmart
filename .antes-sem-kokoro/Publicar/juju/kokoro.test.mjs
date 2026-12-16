import assert from "node:assert";
import { test } from "node:test";
const posted = [];
let workerObj;
globalThis.Worker = class { constructor(){ workerObj=this; } postMessage(m){ posted.push(m); } terminate(){} };
globalThis.AudioContext = class { state="running"; resume(){return Promise.resolve();} createBuffer(){return {copyToChannel(){}};} createBufferSource(){const s={connect(){},start(){setTimeout(()=>s.onended?.(),5);},stop(){}};return s;} destination={}; };
globalThis.location = { origin: "http://x" };
const { prepareKokoro, speakKokoro, stopKokoro, warmKokoro } = await import("./kokoro.js");
test("Kokoro gera a próxima frase enquanto a atual toca", async () => {
  prepareKokoro();
  workerObj.onmessage({ data: { type: "ready" } });
  const reply = (id) => workerObj.onmessage({ data: { id, samples: new Float32Array(2), rate: 24000 } });
  const p1 = speakKokoro("A.", "B.");
  assert.deepEqual(posted.map(m=>m.text), ["A.","B."], "pede A e já adianta B");
  reply(1); assert.equal(await p1, true);
  reply(2);                                   // B chega pronta enquanto A tocava
  const p2 = speakKokoro("B.", "C.");
  assert.deepEqual(posted.map(m=>m.text), ["A.","B.","C."], "B não é pedida de novo; C é adiantada");
  assert.equal(await p2, true, "B toca sem esperar nova geração");
  stopKokoro();


});

test("Kokoro aproveita o áudio já gerado de uma frase e não o descarta ao parar", async () => {
  const before = posted.length;
  warmKokoro("Hello there.");
  assert.equal(posted.length, before + 1, "pede o áudio adiantado");
  stopKokoro();
  const id = posted.at(-1).id;
  workerObj.onmessage({ data: { id, samples: new Float32Array(2), rate: 24000 } });
  const ok = await speakKokoro("Hello there.");
  assert.equal(ok, true);
  assert.equal(posted.length, before + 1, "toca sem pedir de novo");
  stopKokoro();
});
