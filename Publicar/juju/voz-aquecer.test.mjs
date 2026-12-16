import { test, mock } from "node:test";
import assert from "node:assert/strict";

const element = () => {
  const found = new Map();
  return {
    dataset: {}, textContent: "", value: "", hidden: false, children: [{ setAttribute() { } }, { setAttribute() { } }],
    classList: { add() { }, remove() { } }, setAttribute() { }, append() { }, after() { },
    querySelector(s) { if (!found.has(s)) found.set(s, element()); return found.get(s); },
  };
};
const posted = [], mics = [];
let worker;
globalThis.window = globalThis;
globalThis.Worker = class { constructor() { worker = this; } postMessage(m) { posted.push(m); } terminate() { } };
globalThis.AudioContext = class {
  state = "running"; destination = {}; resume() { return Promise.resolve(); }
  createBuffer() { return { copyToChannel() { } }; }
  createBufferSource() { return { connect() { }, start() { }, stop() { } }; }
};
globalThis.location = { origin: "http://x", search: "" };
globalThis.console.info = () => { };
globalThis.speechSynthesis = { getVoices: () => [], cancel() { }, speak() { } };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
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
const { setupVoice } = await import("./voz.js");

test("adianta só depois do ready, só frases completas, e cancela as que o texto final não usa", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const tutor = Object.assign(new EventTarget(), {
    shadowRoot: element(), choice: { lang: "en" }, busy: false, scroll() { }, reply: element(), send() { },
  });
  setupVoice(tutor, Recognition, { en: { speech: "en-US", name: "inglês" } });
  const [, tabs] = made;
  tabs.children[1].onclick(); // aba "Voz"
  mics.at(-1).say("Hello there.");
  mock.timers.tick(700); // enviado: a Juju passa a "pensar"

  const draft = (...lines) => { tutor.draftTalk = lines; tutor.dispatchEvent(new Event("tutor-draft")); };

  draft("How are you? What is your name");
  assert.equal(posted.length, 0, "Kokoro ainda não está pronto: não adianta, e não marca como adiantado");

  worker.onmessage({ data: { type: "ready", device: "wasm", loadMs: 1, warmMs: 1 } });
  draft("How are you? What is your name");
  assert.deepEqual(posted.map((m) => m.text), ["How are you?"], "a última frase pode estar incompleta: fica de fora");
  draft("How are you? What is your name? Nice");
  draft("How are you? What is your name? Nice");
  assert.deepEqual(posted.map((m) => m.text), ["How are you?", "What is your name?"], "cada frase só uma vez");
  assert.ok(posted.every((m) => m.warm === true));

  // O texto final trocou a segunda pergunta: a adiantada sai da fila do worker.
  tutor.lastResult = { talk: ["How are you?", "Where do you live?"], spoken: "How are you? Where do you live?" };
  tutor.dispatchEvent(new Event("tutor-idle"));
  const cancel = posted.find((m) => m.type === "cancel");
  assert.deepEqual(cancel.ids, [posted[1].id]);
  mock.timers.reset();
});
