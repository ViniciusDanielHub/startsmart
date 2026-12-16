// Rode com: node Publicar/juju/idioma.test.mjs
import assert from "node:assert/strict";
import { writtenInPortuguese } from "./idioma.js";

const cases = [
  // [texto, idioma estudado, esperado (é português?)]
  ["I like trabalho very much", "en", false],          // mista: continua sendo inglês
  ["I am muito happy today", "en", false],
  ["My name is Joao and I work hoje", "en", false],
  ["I want to go to the beach tomorrow", "en", false],
  ["She go to school yesterday", "en", false],
  ["Eu gosto de futebol", "en", true],
  ["Eu amo musica brasileira", "en", true],            // sem palavra da lista: o detector pega
  ["Quero aprender inglês", "en", true],
  ["Eu vou para a praia hoje", "en", true],
  ["não sei", "en", true],
  ["hello", "en", false],
  ["Where is the bathroom?", "en", false],
  ["Me gusta la música", "es", false],                 // espanhol não pode virar "português"
  ["Hoy quiero comer una pizza", "es", false],
  ["Eu gosto de música", "es", true],
  ["J'aime beaucoup la musique", "fr", false],
  ["Mi piace la musica italiana", "it", false],
];
let failed = 0;
for (const [text, lang, expected] of cases) {
  const got = writtenInPortuguese(text, lang);
  if (got !== expected) { failed++; console.error(`FALHOU [${lang}] "${text}": esperado ${expected}, veio ${got}`); }
}
assert.equal(failed, 0, `${failed} caso(s) falharam`);
console.log(`ok: ${cases.length} casos`);
