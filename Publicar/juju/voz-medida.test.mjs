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
const mics = [], spoken = [];
globalThis.window = globalThis;
globalThis.location = { origin: "http://x", search: "?medir=1" };
globalThis.console.info = () => { };
globalThis.speechSynthesis = { getVoices: () => [], cancel() { }, speak: (u) => spoken.push(u) };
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
const { mark } = await import("./medida.js");

test("uma troca inteira gera o relatório com as etapas e o mostra na tela com ?medir=1", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const tutor = Object.assign(new EventTarget(), {
    shadowRoot: element(), choice: { lang: "en" }, busy: false, scroll() { }, reply: element(), send() { },
  });
  setupVoice(tutor, Recognition, { en: { speech: "en-US", name: "inglês" } });
  const [, tabs, panel] = made;
  tabs.children[1].onclick(); // aba "Voz"
  const before = globalThis.jujuTempos.length;

  mics.at(-1).say("Hello there.");
  mock.timers.tick(700); // silêncio: envia

  // O que o tutor.js marca de dentro do modelo:
  mark("ia-pedido");
  mark("primeiro-token");
  tutor.draftTalk = ["How are you? What"];
  tutor.dispatchEvent(new Event("tutor-draft")); // 1ª frase completa
  tutor.lastResult = { talk: ["How are you?"], spoken: "How are you?" };
  tutor.dispatchEvent(new Event("tutor-idle")); // resposta pronta; a voz é pedida
  mock.timers.tick(100);
  spoken.at(-1).onstart(); // o navegador começou a falar

  assert.equal(globalThis.jujuTempos.length, before + 1);
  const r = globalThis.jujuTempos.at(-1);
  assert.equal(r.voz, "navegador");
  assert.deepEqual(r.etapas.map(([l]) => l), [
    "silêncio até enviar", "preparo do pedido", "IA: até o 1º token", "IA: até a 1ª frase",
    "IA: resto da resposta", "até pedir a voz", "voz: gerar e começar a tocar",
  ]);
  assert.ok(r.etapas.every(([, ms]) => ms >= 0) && r.total >= 0);
  assert.match(panel.querySelector(".medida").textContent, /até ouvir a Juju \(voz: navegador\)/);
  assert.equal(panel.querySelector(".medida").hidden, false);
  mock.timers.reset();
});
