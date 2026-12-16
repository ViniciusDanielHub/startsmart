// Regras fixas de espanhol, francês e italiano: só o que é erro em quase qualquer contexto.
const rx = (source) => new RegExp(`(?<![\\p{L}'’])(?:${source})(?![\\p{L}])`, "giu");
const AGE = "O verbo da idade é \"ter\".";
const VERB = "O verbo precisa combinar com o sujeito.";
const PREP = "A preposição se junta com o artigo.";
const TWICE = "Essa palavra já indica comparação ou intensidade.";
const GENDER = "Essa palavra tem outro gênero nesse idioma.";
const LIKE = "Com coisas no plural, o verbo \"gostar\" também vai para o plural.";
const pairs = (subject, table) => Object.entries(table).map(([wrong, right]) => [rx(`${subject} ${wrong}`), `${subject} ${right}`, VERB]);
export const LOCAL = {
  es: [
    [rx("(?:soy|estoy con) (\\d+|diez|quince|veint\\p{L}+|treinta|cuarenta|cincuenta)( años)"), "tengo $1$2", AGE],
    ...pairs("yo", { tiene: "tengo", tienes: "tengo", es: "soy", eres: "soy", va: "voy", quiere: "quiero", puede: "puedo", hace: "hago", vive: "vivo" }),
    ...pairs("tú", { tiene: "tienes", es: "eres", va: "vas", quiere: "quieres" }),
    [rx("yo gusto (?:de )?(?=(?:el|la) )"), "me gusta ", "Em espanhol, \"gostar\" se diz com \"me gusta\"."],
    [rx("me gusta (los|las)"), "me gustan $1", LIKE],
    [rx("a el"), "al", PREP], [rx("de el"), "del", PREP],
    [rx("más (mejor|peor)"), "$1", TWICE], [rx("muy mucho"), "muchísimo", TWICE],
    [rx("la (problema|viaje|árbol|color)"), "el $1", GENDER], [rx("el (leche|sal|nariz|sangre)"), "la $1", GENDER],
    [rx("(voy|vas|va|fui|vamos) en el"), "$1 al", "Com o verbo \"ir\", usa-se \"a\"."],
  ],
  fr: [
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
  let fixed = text;
  for (const [pattern, replacement, reason] of LOCAL[lang] ?? []) {
    fixed = fixed.replace(pattern, (match, ...groups) => {
      const out = replacement.replace(/\$(\d)/g, (_, n) => groups[n - 1]);
      reasons.add(reason);
      ids.add(pattern.source);
      return match[0] === match[0].toUpperCase() ? out[0].toUpperCase() + out.slice(1) : out;
    });
  }
  return { fixed, reasons: [...reasons], ids: [...ids] };
}
