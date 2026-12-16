import { test, mock } from "node:test";
import assert from "node:assert/strict";

const element = () => {
  const found = new Map();
  return {
    dataset: {}, textContent: "", value: "", hidden: false, children: [element2(), element2()],
    classList: { add() { }, remove() { } }, setAttribute() { }, append() { }, after() { },
    querySelector(s) { if (!found.has(s)) found.set(s, element()); return found.get(s); },
  };
};
function element2() { return { setAttribute() { } }; }

const spoken = [], mics = [];
globalThis.window = globalThis;
globalThis.speechSynthesis = { getVoices: () => [], cancel() { }, speak: (u) => spoken.push(u) };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
const made = []; // na ordem de criação: estilo, abas, painel
globalThis.document = {
  createElement: () => ({ content: {}, set innerHTML(_) { made.push(this.content.firstChild = element()); } }),
  addEventListener() { },
};
class Recognition {
  constructor() { mics.push(this); }
  start() { }
  abort() { }
  say(text, isFinal = true) { this.onresult({ results: [Object.assign([{ transcript: text }], { isFinal })] }); }
}

const { setupVoice, joinResults, splitSpeech } = await import("./voz.js");

test("Android: resultados cumulativos não duplicam a frase", () => {
  assert.equal(joinResults(["I", "I am", "I am fine"], true), "I am fine");
  assert.equal(joinResults(["no", "no thanks"], false), "no no thanks");
});

test("falas longas são divididas sem perder palavras", () => {
  const text = `Hi! ${"this is a long sentence, ".repeat(20)}ok?`;
  const parts = splitSpeech(text);
  assert.ok(parts.every((p) => p.length <= 180));
  assert.equal(parts.join(" "), text);
});

test("ciclo completo: ouve, envia, fala e volta a ouvir", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const sent = [];
  const tutor = Object.assign(new EventTarget(), {
    shadowRoot: element(), choice: { lang: "en" }, busy: false, scroll() { }, reply: element(),
    send: (text) => sent.push(text),
  });
  setupVoice(tutor, Recognition, { en: { speech: "en-US", name: "inglês" } });
  const [, tabs, panel] = made;
  tabs.children[1].onclick(); // aba "Voz"
  spoken.length = 0; // descarta a fala vazia que libera o áudio no iPhone

  // Frase ainda aberta: espera mais antes de enviar.
  mics.at(-1).say("I am", false);
  mock.timers.tick(1500);
  assert.equal(sent.length, 0);
  mics.at(-1).say("I am fine");
  mock.timers.tick(1400);
  assert.deepEqual(sent, ["I am fine"]);

  tutor.lastResult = { talk: ["Great.", "And you?"], spoken: "Great. And you?" };
  tutor.dispatchEvent(new Event("tutor-idle"));
  mock.timers.tick(100);
  spoken.at(-1).onend();
  assert.deepEqual(spoken.map((u) => u.text), ["Great.", "And you?"]);
  const before = mics.length;
  spoken.at(-1).onend();
  mock.timers.tick(400);
  assert.equal(mics.length, before + 1);
  assert.equal(panel.dataset.state, "listening");

  // Toque na Juju envia na hora; uma queda de rede não pausa a conversa.
  mics.at(-1).onerror({ error: "network" });
  mics.at(-1).onend();
  mock.timers.tick(100);
  assert.equal(panel.dataset.state, "listening");
  mics.at(-1).say("Bye", false);
  panel.querySelector(".orb").onclick();
  assert.equal(sent.at(-1), "Bye");
  mock.timers.reset();
});
