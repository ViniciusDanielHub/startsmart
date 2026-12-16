// Escolhe a voz feminina mais natural que o navegador oferece para o idioma.
const FEMALE = {
  en: /\b(ava|jenny|aria|emma|michelle|sonia|libby|natasha|samantha|allison|susan|zoe|karen|moira|tessa|serena|zira|google us english|google uk english female)\b/i,
  es: /(elvira|ximena|dalia|m[oó]nica|marisol|paulina|helena|laura|sabina|google español)/i,
  fr: /(denise|eloise|vivienne|am[eé]lie|audrey|aur[eé]lie|marie|hortense|julie|google français)/i,
  it: /(elsa|isabella|alice|federica|paola|google italiano)/i,
};

const code = (tag) => tag.replace("_", "-").toLowerCase(); // o Android usa "en_US"

function score(voice, lang) {
  const name = voice.name;
  return (FEMALE[lang.slice(0, 2)]?.test(name) || /\bfemale\b/i.test(name) ? 100 : 0)
    + (/natural|neural|premium|enhanced|aprimorad|siri/i.test(name) ? 50 : 0)
    + (/^google/i.test(name) ? 20 : 0)
    + (code(voice.lang) === code(lang) ? 10 : 0);
}

export function bestVoice(lang) {
  const same = speechSynthesis.getVoices().filter((v) => code(v.lang).split("-")[0] === lang.slice(0, 2));
  return same.sort((a, b) => score(b, lang) - score(a, lang))[0] || null;
}

// A lista de vozes carrega aos poucos: pede já, para estar pronta na primeira fala.
window.speechSynthesis?.getVoices();
