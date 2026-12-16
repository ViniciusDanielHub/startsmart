// Regras fixas de espanhol, francês e italiano: só o que é erro em quase qualquer contexto.
const rx = (source) => new RegExp(`(?<![\\p{L}'’])(?:${source})(?![\\p{L}])`, "giu");
const AGE = "O verbo da idade é \"ter\".";
const VERB = "O verbo precisa combinar com o sujeito.";
const PREP = "A preposição se junta com o artigo.";
const TWICE = "Essa palavra já indica comparação ou intensidade.";
const GENDER = "Essa palavra tem outro gênero nesse idioma.";
const AGREE = "Para \"concordar\", usa-se outro verbo ou preposição nesse idioma.";
const AUX = "No passado, esse verbo usa o auxiliar \"ser\".";
const ELIDE = "Antes de vogal, a palavra se encurta com apóstrofo.";
const LIKE = "Com coisas no plural, o verbo \"gostar\" também vai para o plural.";
const pairs = (subject, table) => Object.entries(table).map(([wrong, right]) => [rx(`(?<!(?<![\\p{L}])(?:como|que|come|che|di|de|a|con|para|entre|per|da|secondo|chez|avec|pour) )${subject} ${wrong}`), `${subject} ${right}`, VERB]);
const PAST_ES = { voy: "fui", tengo: "tuve", hago: "hice", estoy: "estuve" };
// Erros de escrita comuns de brasileiros. Só palavras que, sem a correção, não existem ou quase não se usam.
const SPELLING = {
  es: "tambien:también asi:así despues:después dificil:difícil facil:fácil adios:adiós musica:música dia:día dias:días pais:país manana:mañana espanol:español tambem:también entonses:entonces nesecito:necesito",
  fr: "francais:français tres:très deja:déjà apres:après ecole:école etre:être etudiant:étudiant aujourdhui:aujourd'hui beacoup:beaucoup garcon:garçon frere:frère pere:père mere:mère",
  it: "citta:città cosi:così piu:più gia:già universita:università lunedi:lunedì caffe:caffè perche:perché pò:po' qualcuosa:qualcosa",
};
export const LOCAL = {
  es: [
    ...pairs("él", { tengo: "tiene", soy: "es", voy: "va", quiero: "quiere" }),
    ...pairs("ella", { tengo: "tiene", soy: "es", voy: "va", quiero: "quiere" }),
    ...pairs("nosotros", { tiene: "tenemos", es: "somos", va: "vamos", son: "somos" }),
    ...pairs("ellos", { tiene: "tienen", es: "son", va: "van", quiere: "quieren" }),
    [rx("ayer (yo )?(voy|tengo|hago|estoy)"), (yo, verb) => `ayer ${yo ?? ""}${PAST_ES[verb.toLowerCase()]}`, "Com \"ayer\", o verbo vai para o passado."],
    [rx("soy (?:con )?(hambre|sed|sueño|miedo)"), "tengo $1", "Em espanhol se diz \"ter fome\", \"ter sede\"."],
    [rx("soy de acuerdo"), "estoy de acuerdo", AGREE],
    [rx("muy (mejor|peor)"), "mucho $1", TWICE],
    [rx("la (fin de semana|mapa|idioma)"), "el $1", GENDER], [rx("el (mano|foto)"), "la $1", GENDER],
    [rx("(?:soy|estoy con) (\\d+|diez|quince|veint\\p{L}+|treinta|cuarenta|cincuenta)( años)"), "tengo $1$2", AGE],
    ...pairs("yo", { tiene: "tengo", tienes: "tengo", es: "soy", eres: "soy", va: "voy", quiere: "quiero", puede: "puedo", hace: "hago", vive: "vivo" }),
    ...pairs("tú", { tiene: "tienes", es: "eres", va: "vas", quiere: "quieres" }),
    [rx("yo gusto (?:de )?(?=(?:el|la) )"), "me gusta ", "Em espanhol, \"gostar\" se diz com \"me gusta\"."],
    [rx("me gusta (los|las)"), "me gustan $1", LIKE],
    [rx("a el"), "al", PREP], [rx("de el(?! (?:salvador|país))"), "del", PREP],
    [rx("más (mejor|peor)"), "$1", TWICE], [rx("muy mucho"), "muchísimo", TWICE],
    [rx("la (problema|viaje|árbol|color)"), "el $1", GENDER], [rx("el (leche|sal|nariz|sangre)"), "la $1", GENDER],
    [rx("(voy|vas|va|fui|vamos) en el"), "$1 al", "Com o verbo \"ir\", usa-se \"a\"."],
  ],
  fr: [
    ...pairs("il", { suis: "est", ai: "a", vais: "va" }), ...pairs("elle", { suis: "est", vais: "va" }),
    ...pairs("nous", { est: "sommes", a: "avons", va: "allons", sont: "sommes" }),
    ...pairs("ils", { est: "sont", a: "ont", va: "vont" }),
    [rx("je suis accord"), "je suis d'accord", AGREE],
    [rx("j'ai (allée?|venue?)"), "je suis $1", AUX],
    [rx("si (ils?)"), "s'$1", ELIDE], [rx("que (ils?|elles?)"), "qu'$1", ELIDE],
    [rx("à les (amis|enfants|parents)"), "aux $1", PREP],
    [rx("le (maison|famille|voiture)"), "la $1", GENDER],
    [rx("je suis (\\d+|dix|quinze|vingt|trente|quarante|cinquante)( ans)"), "j'ai $1$2", AGE],
    [rx("je suis (faim|soif|peur|sommeil)"), "j'ai $1", "Em francês se diz \"ter fome\", \"ter sede\"."],
    [rx("je (?:ai|a)"), "j'ai", "\"Je\" se junta com o verbo que começa com vogal."],
    [rx("je (aime|adore|habite|étudie)"), "j'$1", "\"Je\" vira \"j'\" antes de vogal."],
    ...pairs("je", { es: "suis", vas: "vais", veut: "veux", peut: "peux" }),
    ...pairs("tu", { a: "as", est: "es", va: "vas", veut: "veux" }),
    [rx("à le (cinéma|parc|restaurant|travail|marché)"), "au $1", PREP], [rx("de le (cinéma|parc|restaurant|travail|marché)"), "du $1", PREP],
    [rx("à la (cinéma|parc|restaurant)"), "au $1", GENDER],
    [rx("plus meilleur"), "meilleur", TWICE], [rx("très beaucoup"), "beaucoup", TWICE],
  ],
  it: [
    ...pairs("lui", { ho: "ha", vado: "va", voglio: "vuole" }), ...pairs("lei", { ho: "ha", vado: "va" }),
    ...pairs("noi", { è: "siamo", ha: "abbiamo", va: "andiamo" }),
    ...pairs("loro", { è: "sono", ha: "hanno", va: "vanno" }),
    [rx("(?:ho|sono) accordo|ho d'accordo"), "sono d'accordo", AGREE],
    [rx("ho (andat[oa]|stat[oa]|venut[oa])"), "sono $1", AUX],
    [rx("da il"), "dal", PREP], [rx("su il"), "sul", PREP],
    [rx("più meglio"), "meglio", TWICE],
    [rx("la cinema"), "il cinema", GENDER], [rx("il mano"), "la mano", GENDER],
    [rx("(?:sono|tengo) (\\d+|dieci|quindici|vent\\p{L}+|trent\\p{L}+|quarant\\p{L}+)( anni)"), "ho $1$2", AGE],
    [rx("sono (fame|sete|sonno)"), "ho $1", "Em italiano se diz \"ter fome\", \"ter sede\"."],
    ...pairs("io", { ha: "ho", hai: "ho", è: "sono", sei: "sono", va: "vado", vuole: "voglio", può: "posso", fa: "faccio" }),
    ...pairs("tu", { ha: "hai", è: "sei", va: "vai", vuole: "vuoi" }),
    [rx("mi piace (i|le|gli)"), "mi piacciono $1", LIKE],
    [rx("a il"), "al", PREP], [rx("di il"), "del", PREP], [rx("in il"), "nel", PREP],
    [rx("più (migliore|peggiore)"), "$1", TWICE], [rx("molto (buonissimo|bellissimo)"), "$1", TWICE],
    [rx("la (problema|programma)"), "il $1", GENDER],
  ],
};
export function applyLocal(text, lang) {
  const reasons = new Set();
  const ids = new Set();
  let fixed = text.replace(/’/g, "'");
  const words = Object.fromEntries((SPELLING[lang] ?? "").split(" ").map((pair) => pair.split(":")));
  fixed = fixed.replace(/(?<![\p{L}@./-])\p{L}+(?![\p{L}@]|[./-]\p{L})/gu, (word) => {
    const right = words[word.toLowerCase()];
    if (!right) return word;
    const out = word[0] === word[0].toUpperCase() ? right[0].toUpperCase() + right.slice(1) : right;
    reasons.add(`Escreva "${out}", não "${word}".`);
    ids.add(`orto:${word.toLowerCase()}`);
    return out;
  });
  for (const [pattern, replacement, reason] of LOCAL[lang] ?? []) {
    fixed = fixed.replace(pattern, (match, ...groups) => {
      const out = typeof replacement === "function" ? replacement(...groups) : replacement.replace(/\$(\d)/g, (_, n) => groups[n - 1]);
      reasons.add(reason);
      ids.add(pattern.source);
      return match[0] === match[0].toUpperCase() ? out[0].toUpperCase() + out.slice(1) : out;
    });
  }
  return { fixed, reasons: [...reasons], ids: [...ids] };
}
