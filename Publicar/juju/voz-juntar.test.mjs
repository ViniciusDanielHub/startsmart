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
