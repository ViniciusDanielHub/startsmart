// Regras fixas de espanhol, francês e italiano. Frase CERTA não pode ser "corrigida".
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyLocal } from "./local.js";

const ERRADAS = {
  es: [["Él tengo un gato.", "Él tiene un gato."], ["Ayer voy al cine.", "Ayer fui al cine."], ["Tambien hablo espanol.", "También hablo español."], ["Ellos es felices.", "Ellos son felices."], ["Soy 25 años.", "Tengo 25 años."], ["Yo tiene un perro.", "Yo tengo un perro."], ["Soy de acuerdo.", "Estoy de acuerdo."],
    ["Soy con hambre.", "Tengo hambre."], ["Voy a el parque.", "Voy al parque."], ["Me gusta los gatos.", "Me gustan los gatos."]],
  fr: [["Ils est ici.", "Ils sont ici."], ["Je parle francais tres bien.", "Je parle français très bien."], ["Nous a un chien.", "Nous avons un chien."], ["J’ai allé là.", "Je suis allé là."], ["Je suis 25 ans.", "J'ai 25 ans."], ["J'ai allé au parc.", "Je suis allé au parc."], ["Si il veut.", "S'il veut."],
    ["Je vais à le cinéma.", "Je vais au cinéma."], ["Je suis accord.", "Je suis d'accord."]],
  it: [["Loro è qui.", "Loro sono qui."], ["La citta è piu bella.", "La città è più bella."], ["Lui ho un cane.", "Lui ha un cane."], ["Sono 25 anni.", "Ho 25 anni."], ["Ho andato a casa.", "Sono andato a casa."], ["Ho d'accordo.", "Sono d'accordo."],
    ["Mi piace i gatti.", "Mi piacciono i gatti."], ["Vado a il parco.", "Vado al parco."]],
};
const CERTAS = {
  es: ["Uno de nosotros tiene que ir.", "Para ellos es fácil.", "Ayer como hoy, estudio.", "Alguien como yo puede hacerlo.", "Vengo de El Salvador.", "Hablo a él.", "Mi hermano tiene foto.", "Soy de Brasil."],
  fr: ["Chacun de nous a un livre.", "Il est à l'école.", "J'ai 25 ans.", "Je suis allé au parc.", "Il essaie de les voir.", "Je le vois à la maison.", "Je suis d'accord."],
  it: ["Per noi è importante.", "Secondo loro è tardi.", "Uno come io non sono mai stato.", "Ho stima di lui.", "Ho 25 anni.", "Sono d'accordo.", "Mi piace il gatto."],
};

for (const lang of Object.keys(ERRADAS)) {
  test(`${lang}: corrige os erros`, () => {
    for (const [wrong, right] of ERRADAS[lang]) assert.equal(applyLocal(wrong, lang).fixed, right);
  });
  test(`${lang}: não mexe em frase certa`, () => {
    for (const text of CERTAS[lang]) assert.equal(applyLocal(text, lang).fixed, text);
  });
}
